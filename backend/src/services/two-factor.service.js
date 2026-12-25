import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';
import { policy } from '../config/env.js';
import { query, queryOne, withTransaction } from '../config/db.js';
import { decryptSecret, encryptSecret, keyedHash, normalizeBackupCode, randomBackupCode } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { assertPassword } from './password.service.js';
import { revokeUserSessions } from './session.service.js';

const ISSUER = 'Secure Login';
const wrongCode = () =>
  new AppError(400, 'WRONG_CODE', 'That code is not correct or was already used.', {
    code: 'Not correct or already used',
  });

export async function getStatus(userId, executor) {
  const row = await queryOne(
    `SELECT t.enabled_at,
            (SELECT COUNT(*) FROM backup_codes b WHERE b.user_id = t.user_id AND b.used_at IS NULL) AS codes_left
       FROM user_two_factor t WHERE t.user_id = ? AND t.is_enabled = TRUE`,
    [userId],
    executor,
  );
  return { enabled: Boolean(row), enabledAt: row?.enabled_at ?? null, backupCodesLeft: row?.codes_left ?? 0 };
}

export async function startSetup(user, password) {
  await assertPassword(user.id, password);
  const secret = generateSecret();
  const { ciphertext, iv, authTag } = encryptSecret(secret, user.id);
  await withTransaction(async (tx) => {
    // Locks the user row, so two setups cannot overwrite an enabled secret.
    await queryOne('SELECT id FROM users WHERE id = ? FOR UPDATE', [user.id], tx);
    if ((await getStatus(user.id, tx)).enabled) {
      throw new AppError(409, 'ALREADY_ENABLED', 'Two-factor authentication is already on.');
    }
    await query('DELETE FROM user_two_factor WHERE user_id = ?', [user.id], tx);
    await query(
      'INSERT INTO user_two_factor (user_id, secret_ciphertext, secret_iv, secret_auth_tag) VALUES (?, ?, ?, ?)',
      [user.id, ciphertext, iv, authTag],
      tx,
    );
  });
  const uri = generateURI({ issuer: ISSUER, label: user.email, secret });
  return {
    qrCode: await QRCode.toDataURL(uri, { margin: 2, width: 240, errorCorrectionLevel: 'M' }),
    manualKey: secret.match(/.{1,4}/g).join(' '),
    expiresInSeconds: policy.setupSeconds,
  };
}

/** Accepts the previous, current and next 30-second code, and each code only once. */
export async function consumeTotp(userId, code, { enabled = true } = {}, executor) {
  const row = await queryOne(
    `SELECT secret_ciphertext, secret_iv, secret_auth_tag FROM user_two_factor
      WHERE user_id = ? AND is_enabled = ?
        AND (is_enabled = TRUE OR setup_started_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
    [userId, enabled, policy.setupSeconds],
    executor,
  );
  if (!row) return false;
  const secret = decryptSecret(
    { ciphertext: row.secret_ciphertext, iv: row.secret_iv, authTag: row.secret_auth_tag },
    userId,
  );
  const result = await verify({ secret, token: code, epochTolerance: 30 });
  if (!result.valid) return false;
  const update = await query(
    'UPDATE user_two_factor SET last_used_step = ? WHERE user_id = ? AND (last_used_step IS NULL OR last_used_step < ?)',
    [result.timeStep, userId, result.timeStep],
    executor,
  );
  return update.affectedRows === 1;
}

const backupHash = (userId, code) => keyedHash(`backup-code:${userId}`, normalizeBackupCode(code));

export async function consumeBackupCode(userId, code, executor) {
  const update = await query(
    'UPDATE backup_codes SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND code_hash = ? AND used_at IS NULL',
    [userId, backupHash(userId, code)],
    executor,
  );
  return update.affectedRows === 1;
}

export const consumeCode = (userId, { method, code }, executor) =>
  method === 'totp' ? consumeTotp(userId, code, {}, executor) : consumeBackupCode(userId, code, executor);

/** Returns the readable codes. This is the only moment they exist outside the user's hands. */
async function replaceBackupCodes(userId, tx) {
  const codes = new Set();
  while (codes.size < policy.backupCodeCount) codes.add(randomBackupCode());
  await query('DELETE FROM backup_codes WHERE user_id = ?', [userId], tx);
  for (const code of codes) {
    await query('INSERT INTO backup_codes (user_id, code_hash) VALUES (?, ?)', [userId, backupHash(userId, code)], tx);
  }
  return [...codes];
}

export async function enable(userId, sessionId, code) {
  return withTransaction(async (tx) => {
    await queryOne('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId], tx);
    const row = await queryOne(
      `SELECT is_enabled, setup_started_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL ? SECOND) AS is_fresh
         FROM user_two_factor WHERE user_id = ?`,
      [policy.setupSeconds, userId],
      tx,
    );
    if (row?.is_enabled) throw new AppError(409, 'ALREADY_ENABLED', 'Two-factor authentication is already on.');
    if (!row?.is_fresh) throw new AppError(410, 'SETUP_EXPIRED', 'This setup expired. Start again to get a new QR code.');
    if (!(await consumeTotp(userId, code, { enabled: false }, tx))) throw wrongCode();
    await query(
      'UPDATE user_two_factor SET is_enabled = TRUE, enabled_at = UTC_TIMESTAMP() WHERE user_id = ?', [userId], tx,
    );
    // Sessions opened with a password alone should not outlive the switch to 2FA.
    await revokeUserSessions(userId, { exceptSessionId: sessionId }, tx);
    return replaceBackupCodes(userId, tx);
  });
}

async function assertEnabled(userId) {
  if (!(await getStatus(userId)).enabled) {
    throw new AppError(409, 'NOT_ENABLED', 'Two-factor authentication is off.');
  }
}

export async function disable(userId, { password, method, code }) {
  await assertEnabled(userId);
  await assertPassword(userId, password);
  await withTransaction(async (tx) => {
    if (!(await consumeCode(userId, { method, code }, tx))) throw wrongCode();
    await query('DELETE FROM backup_codes WHERE user_id = ?', [userId], tx);
    await query('DELETE FROM user_two_factor WHERE user_id = ?', [userId], tx);
  });
}

export async function regenerateBackupCodes(userId, { password, code }) {
  await assertEnabled(userId);
  await assertPassword(userId, password);
  return withTransaction(async (tx) => {
    if (!(await consumeTotp(userId, code, {}, tx))) throw wrongCode();
    return replaceBackupCodes(userId, tx);
  });
}
