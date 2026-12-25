import { query } from '../config/db.js';

/** Removes records that can no longer be used. Login history is kept for the user. */
export async function removeExpired() {
  await query('DELETE FROM sessions WHERE expires_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await query('DELETE FROM two_factor_challenges WHERE expires_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await query('DELETE FROM password_reset_tokens WHERE expires_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await query('DELETE FROM rate_limits WHERE resets_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)');
  await query('DELETE FROM login_attempts WHERE attempted_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 DAY)');
}
