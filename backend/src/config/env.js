import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

export const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });

const secret = z.string().min(32, 'must be at least 32 characters');
const flag = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    HOST: z.string().default('127.0.0.1'),
    PORT: z.coerce.number().int().default(5050),
    APP_ORIGINS: z.string().transform((v) => v.split(',').map((o) => o.trim()).filter(Boolean)),
    APP_URL: z.url(),
    COOKIE_SECURE: flag.default(false),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    CLIENT_IP_HEADER: z.string().optional(),
    DB_HOST: z.string().default('127.0.0.1'),
    DB_PORT: z.coerce.number().int().default(3306),
    DB_NAME: z.string().regex(/^\w+$/),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_SSL: z.enum(['off', 'private-network', 'verify-ca', 'verify-full']).default('off'),
    DB_SSL_CA: z.string().optional(),
    JWT_SECRET: secret,
    CSRF_SECRET: secret,
    HASH_PEPPER: secret,
    TOTP_ENCRYPTION_KEY: z
      .string()
      .transform((v) => Buffer.from(v, 'base64'))
      .refine((b) => b.length === 32, 'must be 32 bytes in base64'),
    BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),
    MAIL_MODE: z.enum(['file', 'smtp', 'brevo', 'off']).default('file'),
    MAIL_FROM: z.string().default('Secure Login <no-reply@localhost>'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    BREVO_API_KEY: z.string().optional(),
  })
  .refine((e) => e.NODE_ENV !== 'production' || (e.COOKIE_SECURE && e.APP_URL.startsWith('https://')), {
    path: ['COOKIE_SECURE'], message: 'must be true, and APP_URL must start with https://, when NODE_ENV is production',
  })
  .refine((e) => e.MAIL_MODE !== 'brevo' || e.BREVO_API_KEY, { path: ['BREVO_API_KEY'], message: 'is required for brevo' })
  .refine((e) => e.MAIL_MODE !== 'smtp' || e.SMTP_HOST, { path: ['SMTP_HOST'], message: 'is required for smtp' });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only: values may be secrets.
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid configuration. Check backend/.env, or the service variables on Railway.\n${problems}`);
}
export const env = parsed.data;

export const policy = {
  sessionSeconds: 8 * 60 * 60,
  sessionIdleSeconds: 30 * 60,
  challengeSeconds: 5 * 60,
  challengeMaxAttempts: 5,
  setupSeconds: 10 * 60,
  resetTokenSeconds: 30 * 60,
  lockoutThreshold: 5,
  lockoutSeconds: 15 * 60,
  ipFailureLimit: 20,
  ipFailureWindowSeconds: 15 * 60,
  backupCodeCount: 10,
};
