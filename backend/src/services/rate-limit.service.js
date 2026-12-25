import { waitUntil } from '../utils/background.js';
import { query, queryOne } from '../config/db.js';
import { keyedHash } from '../utils/crypto.js';

/** Counter storage for express-rate-limit. If the database fails, the request fails too, so the limit cannot be skipped. */
export class DatabaseStore {
  constructor(name) {
    this.name = name;
  }

  init({ windowMs }) {
    this.windowSeconds = Math.ceil(windowMs / 1000);
  }

  hash(key) {
    return keyedHash('rate-limit', `${this.name}:${key}`);
  }

  async increment(key) {
    const hash = this.hash(key);
    // One atomic statement, so parallel requests are all counted. `hits` is set first because it needs the old resets_at.
    await query(
      `INSERT INTO rate_limits (key_hash, hits, resets_at) VALUES (?, 1, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? SECOND))
       ON DUPLICATE KEY UPDATE
         hits = IF(resets_at <= UTC_TIMESTAMP(3), 1, hits + 1),
         resets_at = IF(resets_at <= UTC_TIMESTAMP(3), VALUES(resets_at), resets_at)`,
      [hash, this.windowSeconds],
    );
    const row = await queryOne(
      'SELECT hits, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(3), resets_at) AS seconds_left FROM rate_limits WHERE key_hash = ?',
      [hash],
    );
    return { totalHits: row.hits, resetTime: new Date(Date.now() + Math.max(0, Number(row.seconds_left)) * 1000) };
  }

  decrement(key) {
    // Runs after the response, when Vercel could otherwise pause the function.
    const work = query('UPDATE rate_limits SET hits = hits - 1 WHERE key_hash = ? AND hits > 0', [this.hash(key)])
      .catch((error) => console.error('[error] Rate limit update failed', error.code));
    waitUntil(work);
    return work;
  }

  async resetKey(key) {
    await query('DELETE FROM rate_limits WHERE key_hash = ?', [this.hash(key)]);
  }
}
