import { policy } from '../config/env.js';
import { query, queryOne } from '../config/db.js';
import { keyedHash } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

// TiDB rejects placeholders in LIMIT when they arrive as strings or decimals, so checked integers are written in.
const integer = (value) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Expected a whole number.');
  return value;
};

const emailKey = (email) => keyedHash('login-email', email);

export const recordAttempt = (email, client, successful, executor) =>
  query(
    'INSERT INTO login_attempts (email_hash, ip_address, was_successful) VALUES (?, ?, ?)',
    [emailKey(email), client.ip, successful],
    executor,
  );

/** Database-backed limit, so restarting the server does not reset it. */
export async function assertIpAllowed(client) {
  const { failures } = await queryOne(
    `SELECT COUNT(*) AS failures FROM login_attempts
      WHERE ip_address = ? AND was_successful = FALSE AND attempted_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND)`,
    [client.ip, policy.ipFailureWindowSeconds],
  );
  if (failures >= policy.ipFailureLimit) {
    throw new AppError(429, 'RATE_LIMITED', 'Too many failed logins from your network. Wait 15 minutes and try again.');
  }
}

export const recordHistory = (userId, client, { successful, method, reason = null }, executor) =>
  query(
    `INSERT INTO login_history (user_id, was_successful, method, failure_reason, ip_address, device, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [userId, successful, method, reason, client.ip, client.device, client.userAgent],
    executor,
  );

/** Atomic, so parallel guesses cannot slip past the threshold. */
export const recordAccountFailure = (userId, executor) =>
  query(
    // MySQL applies these assignments left to right, so locked_until sees the old count.
    `UPDATE users
        SET locked_until = IF(failed_login_count + 1 >= ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND), locked_until),
            failed_login_count = IF(failed_login_count + 1 >= ?, 0, failed_login_count + 1)
      WHERE id = ?`,
    [policy.lockoutThreshold, policy.lockoutSeconds, policy.lockoutThreshold, userId],
    executor,
  );

export const clearAccountFailures = (userId, executor) =>
  query('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?', [userId], executor);

export async function listHistory(userId, { page = 1, result = 'all', pageSize = 15 } = {}) {
  const filter = { all: '', success: ' AND was_successful = TRUE', failure: ' AND was_successful = FALSE' }[result];
  const [rows, { total }] = await Promise.all([
    query(
      `SELECT id, was_successful, method, failure_reason, ip_address, device, logged_in_at
         FROM login_history WHERE user_id = ?${filter} ORDER BY logged_in_at DESC, id DESC
        LIMIT ${integer(pageSize)} OFFSET ${integer((page - 1) * pageSize)}`,
      [userId],
    ),
    queryOne(`SELECT COUNT(*) AS total FROM login_history WHERE user_id = ?${filter}`, [userId]),
  ]);
  return {
    items: rows.map((r) => ({
      id: r.id, successful: Boolean(r.was_successful), method: r.method, failureReason: r.failure_reason,
      ip: r.ip_address, device: r.device, at: r.logged_in_at,
    })),
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    total,
  };
}
