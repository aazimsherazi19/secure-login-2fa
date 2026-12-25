import jwt from 'jsonwebtoken';
import request from 'supertest';
import { expect, test } from 'vitest';
import { query, queryOne } from '../src/config/db.js';
import { PASSWORD, app, browser, cookieFrom, createUser, loggedIn, uniqueEmail } from './helpers.js';

const form = (extra) => ({ fullName: 'Ayesha Khan', email: uniqueEmail(), password: PASSWORD, confirmPassword: PASSWORD, ...extra });

test('registers a user and stores only a bcrypt hash', async () => {
  const data = form();
  const response = await (await browser()).post('/auth/register', data);
  expect(response.status).toBe(201);
  const row = await queryOne('SELECT * FROM users WHERE email = ?', [data.email]);
  expect(row.password_hash).toMatch(/^\$2b\$10\$/);
  expect(JSON.stringify(row)).not.toContain(PASSWORD);
});

test('rejects a duplicate email, ignoring case', async () => {
  const user = await createUser();
  const response = await (await browser()).post('/auth/register', form({ email: user.email.toUpperCase() }));
  expect(response.status).toBe(409);
  expect(response.body.error.code).toBe('EMAIL_TAKEN');
});

test('simultaneous registrations create one account', async () => {
  const data = form();
  const client = await browser();
  const results = await Promise.all([1, 2, 3].map(() => client.post('/auth/register', data)));
  expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
});

test.each([
  ['weak password', { password: 'password', confirmPassword: 'password' }, 'password'],
  ['over 72 bytes', { password: `Aa1!${'x'.repeat(70)}`, confirmPassword: `Aa1!${'x'.repeat(70)}` }, 'password'],
  ['mismatch', { confirmPassword: 'Different-Pass-1' }, 'confirmPassword'],
  ['bad email', { email: 'nope' }, 'email'],
  ['HTML in name', { fullName: '<script>alert(1)</script>' }, 'fullName'],
])('rejects registration with %s', async (_label, extra, field) => {
  const response = await (await browser()).post('/auth/register', form(extra));
  expect(response.status).toBe(400);
  expect(response.body.error.fields).toHaveProperty(field);
});

test('logs in without 2FA using a protected cookie, not a readable token', async () => {
  const user = await createUser();
  const client = await browser();
  const response = await client.post('/auth/login', { email: user.email, password: user.password });
  expect(response.body).toEqual({ status: 'authenticated' });
  const cookie = cookieFrom(response, 'sl_session');
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  const dashboard = await client.get('/user/dashboard');
  expect(dashboard.status).toBe(200);
  expect(dashboard.body.user.email).toBe(user.email);
  expect(dashboard.body.recentActivity[0]).toMatchObject({ successful: true, method: 'password', ip: client.ip, device: 'Chrome on Windows' });
  expect(JSON.stringify(dashboard.body)).not.toMatch(/hash|secret/i);
});

test('wrong password and unknown email get the same answer', async () => {
  const user = await createUser();
  const client = await browser();
  const wrong = await client.post('/auth/login', { email: user.email, password: 'Wrong-Password-1' });
  const unknown = await client.post('/auth/login', { email: uniqueEmail(), password: 'Wrong-Password-1' });
  expect(wrong.status).toBe(401);
  expect(unknown.status).toBe(401);
  expect(wrong.body).toEqual(unknown.body);
});

test('SQL in the login form is treated as text', async () => {
  const user = await createUser();
  const client = await browser();
  expect((await client.post('/auth/login', { email: user.email, password: "' OR '1'='1" })).status).toBe(401);
  expect((await client.post('/auth/login', { email: "x' OR 1=1 -- @example.com", password: 'x' })).status).toBe(400);
  expect((await client.post('/auth/login', { email: { $ne: null }, password: 'x' })).status).toBe(400);
});

test('protected routes reject visitors and forged tokens', async () => {
  for (const url of ['/user/dashboard', '/user/login-history', '/auth/me']) {
    expect((await request(app).get(`/api${url}`)).status).toBe(401);
  }
  const options = { audience: 'session', issuer: 'secure-login', subject: '1', jwtid: 'x' };
  const forged = [jwt.sign({}, 'attacker-key', options), jwt.sign({}, '', { ...options, algorithm: 'none' })];
  for (const token of forged) {
    expect((await request(app).get('/api/user/dashboard').set('Cookie', `sl_session=${token}`)).status).toBe(401);
  }
});

test('logout ends the session on the server, so a copied cookie stops working', async () => {
  const user = await createUser();
  const client = await browser();
  const login = await client.post('/auth/login', { email: user.email, password: user.password });
  const copied = cookieFrom(login, 'sl_session').split(';')[0];
  const withCopy = () => request(app).get('/api/auth/me').set('Cookie', copied);
  expect((await withCopy()).status).toBe(200);
  const logout = await client.post('/auth/logout');
  expect(logout.status).toBe(200);
  expect(cookieFrom(logout, 'sl_session')).toMatch(/Expires=Thu, 01 Jan 1970/);
  expect((await withCopy()).status).toBe(401);
});

test('idle and expired sessions are refused', async () => {
  const user = await createUser();
  const idle = await loggedIn(user);
  await query('UPDATE sessions SET last_seen_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 31 MINUTE) WHERE user_id = ?', [user.id]);
  expect((await idle.get('/auth/me')).status).toBe(401);
  const expired = await loggedIn(user);
  await query('UPDATE sessions SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE user_id = ?', [user.id]);
  expect((await expired.get('/auth/me')).status).toBe(401);
});

test('changes need a CSRF token and an allowed origin', async () => {
  const user = await createUser();
  const client = await loggedIn(user);
  const send = () => client.agent.patch('/api/user/profile').send({ fullName: 'Changed Name' });
  expect((await send()).body.error.code).toBe('CSRF_INVALID');
  expect((await send().set('X-CSRF-Token', 'a'.repeat(43))).body.error.code).toBe('CSRF_INVALID');
  const foreign = await send().set('X-CSRF-Token', client.csrfToken).set('Origin', 'https://evil.example');
  expect(foreign.body.error.code).toBe('ORIGIN_REJECTED');
  expect((await client.patch('/user/profile', { fullName: 'Changed Name' })).status).toBe(200);
});

test('users see only their own login history, with filter and pages', async () => {
  const [first, second] = [await createUser(), await createUser()];
  await (await browser()).post('/auth/login', { email: first.email, password: 'Wrong-Password-1' });
  const client = await loggedIn(first);
  await loggedIn(second);
  const all = await client.get('/user/login-history');
  expect(all.body).toMatchObject({ total: 2, page: 1, pageCount: 1 });
  const failures = await client.get('/user/login-history?result=failure');
  expect(failures.body.items).toHaveLength(1);
  expect(failures.body.items[0].failureReason).toBe('wrong_password');
  expect((await client.get('/user/login-history?page=-1')).status).toBe(400);
});

test('sends security headers and hides internal errors', async () => {
  const response = await request(app).get('/api/health');
  expect(response.headers['content-security-policy']).toContain("default-src 'self'");
  expect(response.headers['x-frame-options']).toBe('DENY');
  expect(response.headers['x-content-type-options']).toBe('nosniff');
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.headers).not.toHaveProperty('x-powered-by');
  const client = await browser();
  const broken = await client.agent.post('/api/auth/login').set('X-CSRF-Token', client.csrfToken)
    .set('Content-Type', 'application/json').send('{"email":');
  expect(broken.status).toBe(400);
  expect(JSON.stringify(broken.body)).not.toMatch(/JSON|position|at /);
});
