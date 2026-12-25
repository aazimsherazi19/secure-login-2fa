import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const ISSUER = 'secure-login';
export const SESSION = 'session';
export const CHALLENGE = '2fa-challenge';

/** The audience separates session tokens from 2FA challenge tokens: neither is accepted as the other. */
export const signToken = (audience, id, userId, seconds) =>
  jwt.sign({}, env.JWT_SECRET, {
    algorithm: 'HS256', issuer: ISSUER, audience, jwtid: id, subject: String(userId), expiresIn: seconds,
  });

export function readToken(audience, token) {
  if (!token) return null;
  try {
    const claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'], issuer: ISSUER, audience });
    return { id: claims.jti, userId: Number(claims.sub) };
  } catch {
    return null;
  }
}
