import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { DatabaseStore } from '../services/rate-limit.service.js';
import { AppError } from '../utils/errors.js';

const MINUTE = 60_000;
const byIp = (req) => ipKeyGenerator(req.ip ?? 'unknown');
const byUser = (req) => `user:${req.user.id}`;

export const defaultLimits = {
  // Counted in memory: it only softens floods, and a database query for every request would add to them.
  general: { windowMs: MINUTE, limit: 200, store: undefined },
  register: { windowMs: 60 * MINUTE, limit: 10 },
  login: { windowMs: 15 * MINUTE, limit: 30 },
  verify: { windowMs: 15 * MINUTE, limit: 30 },
  reset: { windowMs: 15 * MINUTE, limit: 10 },
  // Failed re-authentication inside a session, so a stolen session cannot guess the password.
  sensitive: { windowMs: 15 * MINUTE, limit: 10, keyGenerator: byUser, skipSuccessfulRequests: true },
};

export function createLimiters(overrides = {}) {
  return Object.fromEntries(
    Object.entries(defaultLimits).map(([name, options]) => [
      name,
      rateLimit({
        keyGenerator: byIp,
        // Shared by every copy of the server, and kept when one restarts.
        store: new DatabaseStore(name),
        ...options,
        ...overrides[name],
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, _res, next) =>
          next(new AppError(429, 'RATE_LIMITED', 'Too many attempts. Wait a while and try again.')),
      }),
    ]),
  );
}
