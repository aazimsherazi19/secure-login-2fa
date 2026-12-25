import { env, policy } from '../config/env.js';

export const SESSION_COOKIE = 'sl_session';
export const CHALLENGE_COOKIE = 'sl_2fa';
export const CSRF_COOKIE = 'sl_csrf';

const base = { httpOnly: true, sameSite: 'strict', secure: env.COOKIE_SECURE, path: '/api' };

export const setSessionCookie = (res, token) =>
  res.cookie(SESSION_COOKIE, token, { ...base, maxAge: policy.sessionSeconds * 1000 });
export const setChallengeCookie = (res, token) =>
  res.cookie(CHALLENGE_COOKIE, token, { ...base, maxAge: policy.challengeSeconds * 1000 });
export const setCsrfCookie = (res, value) => res.cookie(CSRF_COOKIE, value, base);
export const clearSessionCookie = (res) => res.clearCookie(SESSION_COOKIE, base);
export const clearChallengeCookie = (res) => res.clearCookie(CHALLENGE_COOKIE, base);
