import { env, policy } from '../config/env.js';
import { query, queryOne, withTransaction } from '../config/db.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { sendMail } from './mail.service.js';
import { hashPassword, replacePassword } from './password.service.js';

const linkInvalid = () => new AppError(400, 'RESET_INVALID', 'This reset link has expired or was already used. Request a new one.');

export async function requestReset(email) {
  const user = await queryOne('SELECT id, full_name, email FROM users WHERE email = ?', [email]);
  if (!user) return;
  const token = randomToken();
  await withTransaction(async (tx) => {
    await query('UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL', [user.id], tx);
    await query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? SECOND))`,
      [user.id, sha256(token), policy.resetTokenSeconds],
      tx,
    );
  });
  // The token is after "#", which browsers never send to a server, so it stays out of access logs.
  await sendMail({
    to: user.email,
    subject: 'Reset your Secure Login password',
    text: `Hello ${user.full_name},\n\nOpen this link within 30 minutes to choose a new password. It works once.\n\n${env.APP_URL}/reset-password#token=${token}\n\nIf you did not ask for this, ignore this message. Your password has not changed.`,
  });
}

export async function resetPassword({ token, password }) {
  const tokenHash = sha256(token);
  const usable = 'FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()';
  // Checked before hashing, so invalid tokens cannot be used to keep the CPU busy.
  if (!(await queryOne(`SELECT id ${usable}`, [tokenHash]))) throw linkInvalid();
  const hash = await hashPassword(password);
  await withTransaction(async (tx) => {
    const row = await queryOne(`SELECT user_id ${usable} FOR UPDATE`, [tokenHash], tx);
    if (!row) throw linkInvalid();
    await replacePassword(row.user_id, hash, {}, tx);
  });
}
