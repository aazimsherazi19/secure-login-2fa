import crypto from 'node:crypto';
import { env } from '../config/env.js';

export const randomToken = () => crypto.randomBytes(32).toString('base64url');

/** For values that are already 256-bit random, where a fast hash is safe. */
export const sha256 = (value) => crypto.createHash('sha256').update(value).digest();

/** Keyed hash, so a database copy alone is not enough to test guesses. */
export const keyedHash = (purpose, value) =>
  crypto.createHmac('sha256', env.HASH_PEPPER).update(`${purpose}:${value}`).digest();

export function encryptSecret(plaintext, userId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', env.TOTP_ENCRYPTION_KEY, iv);
  // Binding the user ID means a secret copied to another row will not decrypt.
  cipher.setAAD(Buffer.from(`totp:${userId}`));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return { ciphertext, iv, authTag: cipher.getAuthTag() };
}

export function decryptSecret({ ciphertext, iv, authTag }, userId) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', env.TOTP_ENCRYPTION_KEY, iv, { authTagLength: 16 });
  decipher.setAAD(Buffer.from(`totp:${userId}`));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

// No 0/O, 1/I/L or U, to avoid misreading a printed code. 30^12 is about 2^59.
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

export function randomBackupCode() {
  const chars = Array.from({ length: 12 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
  return chars.match(/.{4}/g).join('-');
}

export const normalizeBackupCode = (code) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
