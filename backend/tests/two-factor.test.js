import request from 'supertest';
import { expect, test } from 'vitest';
import { query, queryOne } from '../src/config/db.js';
import { decryptSecret } from '../src/utils/crypto.js';
import {
  app, atChallenge, browser, cookieFrom, createUser, createUserWith2fa, forgetLastCode, loggedIn, totp, wrongTotp,
} from './helpers.js';

test('sets up 2FA: encrypted secret, first code required, ten backup codes', async () => {
  const user = await createUser();
  const client = await loggedIn(user);
  expect((await client.post('/2fa/setup', { password: 'Wrong-Password-1' })).body.error.code).toBe('WRONG_PASSWORD');
  const setup = await client.post('/2fa/setup', { password: user.password });
  expect(setup.body.qrCode).toMatch(/^data:image\/png;base64,/);
  const secret = setup.body.manualKey.replaceAll(' ', '');

  // Not active until a code is confirmed.
  expect((await client.get('/auth/me')).body.twoFactor.enabled).toBe(false);
  expect((await client.post('/2fa/enable', { code: await wrongTotp(secret) })).body.error.code).toBe('WRONG_CODE');
  expect((await client.get('/auth/me')).body.twoFactor.enabled).toBe(false);

  const enabled = await client.post('/2fa/enable', { code: await totp(secret) });
  expect(enabled.status).toBe(200);
  expect(new Set(enabled.body.backupCodes).size).toBe(10);
  expect((await client.get('/auth/me')).body.twoFactor).toMatchObject({ enabled: true, backupCodesLeft: 10 });

  const row = await queryOne('SELECT * FROM user_two_factor WHERE user_id = ?', [user.id]);
  expect(row.secret_ciphertext.toString('utf8')).not.toContain(secret);
  const stored = { ciphertext: row.secret_ciphertext, iv: row.secret_iv, authTag: row.secret_auth_tag };
  expect(decryptSecret(stored, user.id)).toBe(secret);
  expect(() => decryptSecret(stored, user.id + 1)).toThrow();
  const tampered = Buffer.from(stored.ciphertext);
  tampered[0] ^= 1;
  expect(() => decryptSecret({ ...stored, ciphertext: tampered }, user.id)).toThrow();

  const hashes = await query('SELECT code_hash FROM backup_codes WHERE user_id = ?', [user.id]);
  expect(hashes).toHaveLength(10);
  expect(hashes[0].code_hash).toHaveLength(32);
  // The secret cannot be fetched again.
  expect((await client.post('/2fa/setup', { password: user.password })).status).toBe(409);
});

test('an abandoned setup expires', async () => {
  const user = await createUser();
  const client = await loggedIn(user);
  const setup = await client.post('/2fa/setup', { password: user.password });
  await query('UPDATE user_two_factor SET setup_started_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 11 MINUTE) WHERE user_id = ?', [user.id]);
  const response = await client.post('/2fa/enable', { code: await totp(setup.body.manualKey.replaceAll(' ', '')) });
  expect(response.body.error.code).toBe('SETUP_EXPIRED');
});

test('the password alone does not open a session, and a valid code does', async () => {
  const user = await createUserWith2fa();
  const client = await browser();
  const step1 = await client.post('/auth/login', { email: user.email, password: user.password });
  expect(step1.body).toEqual({ status: 'two_factor_required' });
  expect(cookieFrom(step1, 'sl_session') ?? '').not.toMatch(/sl_session=e/);
  expect((await client.get('/user/dashboard')).status).toBe(401);
  // The challenge token is refused where a session token belongs.
  const challengeToken = cookieFrom(step1, 'sl_2fa').split(';')[0].split('=')[1];
  const swapped = await request(app).get('/api/user/dashboard').set('Cookie', `sl_session=${challengeToken}`);
  expect(swapped.status).toBe(401);

  const step2 = await client.post('/auth/2fa/verify', { method: 'totp', code: await totp(user.secret) });
  expect(step2.body).toEqual({ status: 'authenticated' });
  expect((await client.get('/user/dashboard')).body.recentActivity[0]).toMatchObject({ successful: true, method: 'totp' });
});

test('rejects a wrong code and closes the challenge after five', async () => {
  const user = await createUserWith2fa();
  const client = await atChallenge(user);
  const code = await wrongTotp(user.secret);
  for (let i = 0; i < 4; i += 1) {
    expect((await client.post('/auth/2fa/verify', { method: 'totp', code })).body.error.code).toBe('WRONG_CODE');
  }
  expect((await client.post('/auth/2fa/verify', { method: 'totp', code })).body.error.code).toBe('CHALLENGE_INVALID');
  const valid = await client.post('/auth/2fa/verify', { method: 'totp', code: await totp(user.secret) });
  expect(valid.status).toBe(401);
  // Failed codes also lock the account, so a new password login does not give five more tries.
  const again = await client.post('/auth/login', { email: user.email, password: user.password });
  expect(again.body.error.code).toBe('LOGIN_FAILED');
});

test('rejects an expired challenge', async () => {
  const user = await createUserWith2fa();
  const client = await atChallenge(user);
  const { secondsLeft } = (await client.get('/auth/2fa/challenge')).body;
  expect(secondsLeft).toBeGreaterThan(270);
  expect(secondsLeft).toBeLessThanOrEqual(300);
  await query('UPDATE two_factor_challenges SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE user_id = ?', [user.id]);
  const response = await client.post('/auth/2fa/verify', { method: 'totp', code: await totp(user.secret) });
  expect(response.status).toBe(401);
  expect(response.body.error.code).toBe('CHALLENGE_INVALID');
});

test('a completed challenge cannot be used again, even with a new code', async () => {
  const user = await createUserWith2fa();
  const client = await browser();
  const login = await client.post('/auth/login', { email: user.email, password: user.password });
  const oldChallenge = cookieFrom(login, 'sl_2fa').split(';')[0];
  expect((await client.post('/auth/2fa/verify', { method: 'totp', code: await totp(user.secret) })).status).toBe(200);
  await forgetLastCode(user);
  const attacker = await browser();
  attacker.agent.jar.setCookie(`${oldChallenge}; Path=/api`, '127.0.0.1', '/api');
  const reuse = await attacker.post('/auth/2fa/verify', { method: 'totp', code: await totp(user.secret) });
  expect(reuse.body.error.code).toBe('CHALLENGE_INVALID');
});

test('one challenge submitted several times at once opens one session', async () => {
  const user = await createUserWith2fa();
  const client = await atChallenge(user);
  await query('DELETE FROM sessions WHERE user_id = ?', [user.id]);
  const code = await totp(user.secret);
  const results = await Promise.all([1, 2, 3, 4].map(() => client.post('/auth/2fa/verify', { method: 'totp', code })));
  expect(results.filter((r) => r.status === 200)).toHaveLength(1);
  expect(await query('SELECT id FROM sessions WHERE user_id = ?', [user.id])).toHaveLength(1);
});

test('the same authenticator code is not accepted twice', async () => {
  const user = await createUserWith2fa();
  const code = await totp(user.secret);
  const [first, second] = [await atChallenge(user), await atChallenge(user)];
  expect((await first.post('/auth/2fa/verify', { method: 'totp', code })).status).toBe(200);
  expect((await second.post('/auth/2fa/verify', { method: 'totp', code })).body.error.code).toBe('WRONG_CODE');
});

test('a backup code logs in once', async () => {
  const user = await createUserWith2fa();
  const code = user.backupCodes[0];
  const first = await atChallenge(user);
  // Lower case without dashes is accepted too.
  expect((await first.post('/auth/2fa/verify', { method: 'backup_code', code: code.replaceAll('-', '').toLowerCase() })).status).toBe(200);
  expect((await first.get('/auth/me')).body.twoFactor.backupCodesLeft).toBe(9);
  const second = await atChallenge(user);
  expect((await second.post('/auth/2fa/verify', { method: 'backup_code', code })).body.error.code).toBe('WRONG_CODE');
});

test('new backup codes need the password and a code, and replace the old ones', async () => {
  const user = await createUserWith2fa();
  const post = async (password, code) => user.client.post('/2fa/backup-codes', { password, code });
  expect((await post('Wrong-Password-1', await totp(user.secret))).body.error.code).toBe('WRONG_PASSWORD');
  expect((await post(user.password, await wrongTotp(user.secret))).body.error.code).toBe('WRONG_CODE');
  const renewed = await post(user.password, await totp(user.secret));
  expect(renewed.body.backupCodes).toHaveLength(10);
  const client = await atChallenge(user);
  const verify = (code) => client.post('/auth/2fa/verify', { method: 'backup_code', code });
  expect((await verify(user.backupCodes[1])).status).toBe(401);
  expect((await verify(renewed.body.backupCodes[0])).status).toBe(200);
});

test('turning 2FA off needs the password and a code, then login has one step', async () => {
  const user = await createUserWith2fa();
  const body = { password: user.password, method: 'totp' };
  expect((await user.client.post('/2fa/disable', { ...body, code: await wrongTotp(user.secret) })).status).toBe(400);
  expect((await user.client.post('/2fa/disable', { ...body, code: await totp(user.secret) })).status).toBe(200);
  expect(await queryOne('SELECT 1 AS x FROM user_two_factor WHERE user_id = ?', [user.id])).toBeNull();
  expect(await queryOne('SELECT 1 AS x FROM backup_codes WHERE user_id = ?', [user.id])).toBeNull();
  await loggedIn(user);
});
