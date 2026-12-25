import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { CSRF_COOKIE, setCsrfCookie } from '../utils/cookies.js';
import { randomToken, safeEqual } from '../utils/crypto.js';

const tokenFor = (value) => crypto.createHmac('sha256', env.CSRF_SECRET).update(value).digest('base64url');
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function issueCsrfToken(req, res) {
  let value = req.cookies[CSRF_COOKIE];
  if (typeof value !== 'string' || value.length !== 43) {
    value = randomToken();
    setCsrfCookie(res, value);
  }
  res.json({ csrfToken: tokenFor(value) });
}

/** Origin check plus a signed double-submit token, on top of SameSite=Strict cookies. */
export function csrfProtection(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !env.APP_ORIGINS.includes(origin)) {
    return next(new AppError(403, 'ORIGIN_REJECTED', 'This request came from an address that is not allowed.'));
  }
  const cookie = req.cookies[CSRF_COOKIE];
  const header = req.get('x-csrf-token');
  if (typeof cookie !== 'string' || !header || !safeEqual(header, tokenFor(cookie))) {
    return next(new AppError(403, 'CSRF_INVALID', 'Your security token expired. Try again.'));
  }
  next();
}
