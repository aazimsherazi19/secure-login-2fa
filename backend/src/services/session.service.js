import { policy } from '../config/env.js';
import { query, queryOne } from '../config/db.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { SESSION, readToken, signToken } from '../utils/tokens.js';

/** Creates the server-side record first; the returned JWT is only a signed pointer to it. */
export async function createSession(userId, executor) {
  const id = randomToken();
  await query(
    'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))',
    [userId, sha256(id), policy.sessionSeconds],
    executor,
  );
  return signToken(SESSION, id, userId, policy.sessionSeconds);
}

export async function findActiveSession(token) {
  const claims = readToken(SESSION, token);
  if (!claims) return null;
  const row = await queryOne(
    `SELECT s.id AS session_id, s.last_seen_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 60 SECOND) AS is_stale,
            u.id, u.full_name, u.email, u.created_at, u.password_changed_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.user_id = ? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP()
        AND s.last_seen_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND)`,
    [sha256(claims.id), claims.userId, policy.sessionIdleSeconds],
  );
  if (!row) return null;
  if (row.is_stale) await query('UPDATE sessions SET last_seen_at = UTC_TIMESTAMP() WHERE id = ?', [row.session_id]);
  return {
    sessionId: row.session_id,
    user: {
      id: row.id, fullName: row.full_name, email: row.email,
      createdAt: row.created_at, passwordChangedAt: row.password_changed_at,
    },
  };
}

export async function revokeSessionToken(token, executor) {
  const claims = readToken(SESSION, token);
  if (claims) {
    await query(
      'UPDATE sessions SET revoked_at = UTC_TIMESTAMP() WHERE token_hash = ? AND revoked_at IS NULL',
      [sha256(claims.id)],
      executor,
    );
  }
}

export const revokeUserSessions = (userId, { exceptSessionId = 0 } = {}, executor) =>
  query(
    'UPDATE sessions SET revoked_at = UTC_TIMESTAMP() WHERE user_id = ? AND id <> ? AND revoked_at IS NULL',
    [userId, exceptSessionId],
    executor,
  );
