import { AppError } from '../utils/errors.js';
import { SESSION_COOKIE, clearSessionCookie } from '../utils/cookies.js';
import { findActiveSession } from '../services/session.service.js';

/** Accepts only a full session. A pending 2FA challenge uses a different cookie and token audience. */
export async function requireAuth(req, res, next) {
  const session = await findActiveSession(req.cookies[SESSION_COOKIE]);
  if (!session) {
    if (req.cookies[SESSION_COOKIE]) clearSessionCookie(res);
    throw new AppError(401, 'NOT_AUTHENTICATED', 'Log in to continue.');
  }
  req.user = session.user;
  req.sessionId = session.sessionId;
  next();
}
