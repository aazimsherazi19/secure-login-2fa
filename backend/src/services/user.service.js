import { query, queryOne } from '../config/db.js';
import { listHistory } from './activity.service.js';
import { getStatus } from './two-factor.service.js';

export const updateProfile = (userId, { fullName }) =>
  query('UPDATE users SET full_name = ? WHERE id = ?', [fullName, userId]);

/** Every item here is measured from stored data. */
export async function getDashboard(user) {
  const [twoFactor, history, recent, sessions] = await Promise.all([
    getStatus(user.id),
    listHistory(user.id, { pageSize: 5 }),
    queryOne(
      `SELECT COUNT(*) AS failures FROM login_history
        WHERE user_id = ? AND was_successful = FALSE AND logged_in_at > DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)`,
      [user.id],
    ),
    queryOne(
      'SELECT COUNT(*) AS active FROM sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > UTC_TIMESTAMP()',
      [user.id],
    ),
  ]);
  const checks = [
    { id: 'two_factor', ok: twoFactor.enabled },
    ...(twoFactor.enabled ? [{ id: 'backup_codes', ok: twoFactor.backupCodesLeft >= 3 }] : []),
    { id: 'failed_logins', ok: recent.failures < 5 },
  ];
  return {
    user,
    twoFactor,
    security: {
      status: checks.every((c) => c.ok) ? 'strong' : 'needs_attention',
      checks,
      failedLoginsLast7Days: recent.failures,
      activeSessions: sessions.active,
    },
    recentActivity: history.items,
  };
}
