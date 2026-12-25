import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { query, queryOne, withTransaction } from '../config/db.js';
import { AppError } from '../utils/errors.js';
import { randomToken } from '../utils/crypto.js';
import { revokeUserSessions } from './session.service.js';

export const hashPassword = (password) => bcrypt.hash(password, env.BCRYPT_COST);

// Compared when the email is unknown, so both cases take the same time.
const dummyHash = bcrypt.hashSync(randomToken(), env.BCRYPT_COST);
export const comparePassword = (password, hash) => bcrypt.compare(password, hash ?? dummyHash);

/** Used before sensitive changes inside a session. */
export async function assertPassword(userId, password, field = 'password') {
  const user = await queryOne('SELECT password_hash FROM users WHERE id = ?', [userId]);
  if (!(await comparePassword(password, user?.password_hash))) {
    throw new AppError(400, 'WRONG_PASSWORD', 'That password is not correct.', { [field]: 'That password is not correct' });
  }
}

/** Sets a password and removes every way in that the old one may have opened. */
export async function replacePassword(userId, passwordHash, { keepSessionId } = {}, executor) {
  await query(
    `UPDATE users SET password_hash = ?, password_changed_at = UTC_TIMESTAMP(), failed_login_count = 0,
            locked_until = NULL WHERE id = ?`,
    [passwordHash, userId],
    executor,
  );
  await revokeUserSessions(userId, { exceptSessionId: keepSessionId }, executor);
  await query(
    'UPDATE two_factor_challenges SET consumed_at = UTC_TIMESTAMP() WHERE user_id = ? AND consumed_at IS NULL',
    [userId],
    executor,
  );
  await query(
    'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL',
    [userId],
    executor,
  );
}

export async function changePassword(userId, sessionId, { currentPassword, newPassword }) {
  await assertPassword(userId, currentPassword, 'currentPassword');
  const hash = await hashPassword(newPassword);
  await withTransaction((tx) => replacePassword(userId, hash, { keepSessionId: sessionId }, tx));
}
