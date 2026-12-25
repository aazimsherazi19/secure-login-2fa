import { beforeAll, expect, test, vi } from 'vitest';
import { query, queryOne } from '../src/config/db.js';
import { setMailSender } from '../src/services/mail.service.js';
import { sha256 } from '../src/utils/crypto.js';
import { atChallenge, browser, createUser, createUserWith2fa, loggedIn, uniqueEmail } from './helpers.js';

const NEW = 'Brand-New-Pass-77';
const inbox = [];
beforeAll(() => setMailSender(async (message) => { inbox.push(message); }));

async function requestToken(user) {
  const sentBefore = inbox.filter((m) => m.to === user.email).length;
  await (await browser()).post('/auth/forgot-password', { email: user.email });
  const mail = await vi.waitFor(() => {
    const mine = inbox.filter((m) => m.to === user.email);
    expect(mine.length).toBeGreaterThan(sentBefore);
    return mine.at(-1);
  }, 5000);
  return mail.text.match(/#token=([\w-]{43})/)[1];
}
const reset = async (token, password = NEW) =>
  (await browser()).post('/auth/reset-password', { token, password, confirmPassword: password });

test('resets the password once, ends sessions and clears a lockout', async () => {
  const user = await createUser();
  const session = await loggedIn(user);
  await query('UPDATE users SET locked_until = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE) WHERE id = ?', [user.id]);
  const token = await requestToken(user);
  const row = await queryOne('SELECT * FROM password_reset_tokens WHERE user_id = ?', [user.id]);
  expect(row.token_hash.equals(sha256(token))).toBe(true);

  expect((await reset(token, 'weak')).status).toBe(400);
  expect((await reset(token)).status).toBe(200);
  expect((await session.get('/auth/me')).status).toBe(401);
  const reuse = await reset(token, 'Another-Pass-88');
  expect(reuse.body.error.code).toBe('RESET_INVALID');
  await loggedIn({ ...user, password: NEW });
  expect((await (await browser()).post('/auth/login', { email: user.email, password: user.password })).status).toBe(401);
});

test('rejects an expired reset token', async () => {
  const user = await createUser();
  const token = await requestToken(user);
  await query('UPDATE password_reset_tokens SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE user_id = ?', [user.id]);
  expect((await reset(token)).body.error.code).toBe('RESET_INVALID');
  await loggedIn(user);
});

test('a newer reset link cancels the older one', async () => {
  const user = await createUser();
  const older = await requestToken(user);
  const newer = await requestToken(user);
  expect((await reset(older)).status).toBe(400);
  expect((await reset(newer)).status).toBe(200);
});

test('forgot password does not reveal accounts or write tokens to the log', async () => {
  const logs = ['log', 'error', 'warn', 'info'].map((method) => vi.spyOn(console, method));
  const user = await createUser();
  const known = await (await browser()).post('/auth/forgot-password', { email: user.email });
  const unknown = await (await browser()).post('/auth/forgot-password', { email: uniqueEmail() });
  expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
  const token = await requestToken(user);
  const printed = JSON.stringify(logs.flatMap((spy) => spy.mock.calls));
  vi.restoreAllMocks();
  expect(printed).not.toContain(token);
});

test('a password reset does not bypass 2FA', async () => {
  const user = await createUserWith2fa();
  expect((await reset(await requestToken(user))).status).toBe(200);
  const client = await atChallenge({ ...user, password: NEW });
  expect((await client.get('/auth/me')).status).toBe(401);
});

test('changing the password keeps this session and ends the others', async () => {
  const user = await createUser();
  const [here, elsewhere] = [await loggedIn(user), await loggedIn(user)];
  const change = (currentPassword, newPassword) =>
    here.post('/user/password', { currentPassword, newPassword, confirmPassword: newPassword });
  expect((await change('Wrong-Password-1', NEW)).body.error.fields).toHaveProperty('currentPassword');
  expect((await change(user.password, user.password)).status).toBe(400);
  expect((await change(user.password, NEW)).status).toBe(200);
  expect((await here.get('/auth/me')).status).toBe(200);
  expect((await elsewhere.get('/auth/me')).status).toBe(401);
  await loggedIn({ ...user, password: NEW });
});
