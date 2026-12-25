import { waitUntil } from '../utils/background.js';
import { env } from '../config/env.js';
import * as authService from '../services/auth.service.js';
import * as resetService from '../services/reset.service.js';
import { revokeSessionToken } from '../services/session.service.js';
import { getStatus } from '../services/two-factor.service.js';
import { describeClient } from '../utils/client.js';
import { AppError } from '../utils/errors.js';
import {
  CHALLENGE_COOKIE, SESSION_COOKIE, clearChallengeCookie, clearSessionCookie, setChallengeCookie, setSessionCookie,
} from '../utils/cookies.js';

export async function register(req, res) {
  await authService.register(req.input);
  res.status(201).json({ message: 'Account created. You can log in now.' });
}

export async function login(req, res) {
  const result = await authService.login(req.input, describeClient(req));
  // A new login replaces whatever session this browser had.
  await revokeSessionToken(req.cookies[SESSION_COOKIE]);
  if (result.challengeToken) {
    clearSessionCookie(res);
    setChallengeCookie(res, result.challengeToken);
    return res.json({ status: 'two_factor_required' });
  }
  clearChallengeCookie(res);
  setSessionCookie(res, result.sessionToken);
  res.json({ status: 'authenticated' });
}

export async function challenge(req, res) {
  res.json(await authService.describeChallenge(req.cookies[CHALLENGE_COOKIE]));
}

export async function verify(req, res) {
  try {
    const token = await authService.verifyChallenge(req.cookies[CHALLENGE_COOKIE], req.input, describeClient(req));
    clearChallengeCookie(res);
    setSessionCookie(res, token);
    res.json({ status: 'authenticated' });
  } catch (error) {
    if (error.code === 'CHALLENGE_INVALID') clearChallengeCookie(res);
    throw error;
  }
}

export async function logout(req, res) {
  await revokeSessionToken(req.cookies[SESSION_COOKIE]);
  await authService.cancelChallenge(req.cookies[CHALLENGE_COOKIE]);
  clearSessionCookie(res);
  clearChallengeCookie(res);
  res.json({ message: 'Logged out.' });
}

export async function me(req, res) {
  res.json({ user: req.user, twoFactor: await getStatus(req.user.id) });
}

export function forgotPassword(req, res) {
  if (env.MAIL_MODE === 'off') {
    throw new AppError(503, 'MAIL_OFF', 'Password reset by email is not available on this site yet.');
  }
  // Answers before doing the work, so timing does not show whether the account exists.
  res.json({ message: 'If an account uses that email, a reset link is on its way.' });
  // On Vercel, waitUntil keeps the function running until the email is sent. Elsewhere it changes nothing.
  waitUntil(resetService.requestReset(req.input.email).catch((error) => {
    console.error('[error] Password reset email failed', error.code ?? error.name);
  }));
}

export async function resetPassword(req, res) {
  await resetService.resetPassword(req.input);
  clearSessionCookie(res);
  clearChallengeCookie(res);
  res.json({ message: 'Password changed. Log in with your new password.' });
}
