import crypto from 'node:crypto';
import { generate } from 'otplib';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { query, queryOne } from '../src/config/db.js';

export const PASSWORD = 'Correct-Horse-42';
const relaxed = Object.fromEntries(
  ['general', 'register', 'login', 'verify', 'reset', 'sensitive'].map((name) => [name, { limit: 10000 }]),
);
/** Real app with the per-process limiters relaxed. Database-backed limits and lockout stay on. */
export const app = createApp({ limits: relaxed, trustProxy: 1 });

export const uniqueEmail = () => `u${crypto.randomBytes(8).toString('hex')}@example.com`;
export const uniqueIp = () => `10.${[0, 0, 0].map(() => crypto.randomInt(1, 255)).join('.')}`;

/** Behaves like one browser: keeps cookies and sends the CSRF token. */
export async function browser({ target = app, ip = uniqueIp() } = {}) {
  const agent = request.agent(target);
  const { body } = await agent.get('/api/auth/csrf').set('X-Forwarded-For', ip);
  const send = (method) => (url, data) =>
    agent[method](`/api${url}`).set('X-Forwarded-For', ip).set('X-CSRF-Token', body.csrfToken)
      .set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36').send(data);
  return {
    agent, ip, csrfToken: body.csrfToken, post: send('post'), patch: send('patch'),
    get: (url) => agent.get(`/api${url}`).set('X-Forwarded-For', ip),
  };
}

export async function createUser(email = uniqueEmail(), password = PASSWORD) {
  const client = await browser();
  const response = await client.post('/auth/register', { fullName: 'Test User', email, password, confirmPassword: password });
  if (response.status !== 201) throw new Error(JSON.stringify(response.body));
  return { email, password, id: (await queryOne('SELECT id FROM users WHERE email = ?', [email])).id };
}

export async function loggedIn(user, options) {
  const client = await browser(options);
  const response = await client.post('/auth/login', { email: user.email, password: user.password });
  if (response.body.status !== 'authenticated') throw new Error(JSON.stringify(response.body));
  return client;
}

export const totp = (secret, offsetSeconds = 0) => generate({ secret, epoch: Math.floor(Date.now() / 1000) + offsetSeconds });
export async function wrongTotp(secret) {
  const valid = await Promise.all([-60, -30, 0, 30, 60].map((s) => totp(secret, s)));
  return ['000000', '111111', '222222', '333333', '444444', '555555'].find((c) => !valid.includes(c));
}
/** Lets a test log in again in the same 30 seconds. Replay protection has its own test. */
export const forgetLastCode = (user) => query('UPDATE user_two_factor SET last_used_step = NULL WHERE user_id = ?', [user.id]);

export async function createUserWith2fa() {
  const user = await createUser();
  const client = await loggedIn(user);
  const setup = await client.post('/2fa/setup', { password: user.password });
  const secret = setup.body.manualKey.replaceAll(' ', '');
  const enabled = await client.post('/2fa/enable', { code: await totp(secret) });
  if (enabled.status !== 200) throw new Error(JSON.stringify(enabled.body));
  await forgetLastCode(user);
  return { ...user, secret, backupCodes: enabled.body.backupCodes, client };
}

/** Password step done, code step still pending. */
export async function atChallenge(user, options) {
  const client = await browser(options);
  const response = await client.post('/auth/login', { email: user.email, password: user.password });
  if (response.body.status !== 'two_factor_required') throw new Error(JSON.stringify(response.body));
  return client;
}
export const cookieFrom = (response, name) =>
  (response.headers['set-cookie'] ?? []).find((c) => c.startsWith(`${name}=`));
