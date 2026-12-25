import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, expect, test, vi } from 'vitest';
import { databaseSsl } from '../src/config/db-ssl.js';
import { whenDatabaseIsUp } from '../src/config/db-wait.js';
import { clientIp } from '../src/middleware/client-ip.js';

const backend = path.resolve(import.meta.dirname, '..');
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.unstubAllEnvs(); });

test('only Railway\'s private network may be used without TLS', () => {
  const connect = (DB_HOST) => databaseSsl({ DB_HOST, DB_SSL: 'private-network' });
  expect(connect('mysql.railway.internal')).toBeUndefined();
  for (const host of ['x.proxy.rlwy.net', 'mysql.railway.internal.example.com', 'railway.internal', '', undefined]) {
    expect(() => connect(host)).toThrow(/railway\.internal/);
  }
  expect(() => databaseSsl({ DB_HOST: 'mysql.railway.internal', DB_SSL: 'off' })).toThrow(/DB_SSL/);
});

test('waits for a starting database, but not after a wrong password', async () => {
  const failing = (code, times) => {
    let calls = 0;
    const work = async () => { calls += 1; if (calls <= times) throw Object.assign(new Error(code), { code }); return calls; };
    return whenDatabaseIsUp(work, { attempts: 3, delay: 1 }).then((v) => v, (e) => [e.code, calls]);
  };
  expect(await failing('ECONNREFUSED', 2)).toBe(3);
  expect(await failing('ECONNREFUSED', 9)).toEqual(['ECONNREFUSED', 3]);
  expect(await failing('ER_ACCESS_DENIED_ERROR', 9)).toEqual(['ER_ACCESS_DENIED_ERROR', 1]);
});

test('takes the visitor address from the chosen header only when it is an address', async () => {
  const app = express();
  app.use(clientIp('X-Real-IP'));
  app.get('/', (req, res) => res.json({ ip: req.ip }));
  const ip = async (headers) => (await request(app).get('/').set(headers)).body.ip;
  expect(await ip({ 'X-Real-IP': '203.0.113.7', 'X-Forwarded-For': '198.51.100.1' })).toBe('203.0.113.7');
  expect(await ip({ 'X-Real-IP': '2001:db8::1' })).toBe('2001:db8::1');
  expect(await ip({ 'X-Real-IP': 'not an address', 'X-Forwarded-For': '198.51.100.1' })).toMatch(/127\.0\.0\.1$/);
});

test('refuses to start in production without secure cookies and HTTPS', () => {
  const start = (settings) => {
    try {
      execFileSync(process.execPath, ['-e', "await import('./src/config/env.js')", '--input-type=module'], {
        cwd: backend, stdio: 'pipe', env: { ...process.env, NODE_ENV: 'production', ...settings },
      });
      return 'ok';
    } catch (error) { return String(error.stderr); }
  };
  expect(start({ COOKIE_SECURE: 'false', APP_URL: 'https://a.example' })).toMatch(/COOKIE_SECURE/);
  expect(start({ COOKIE_SECURE: 'true', APP_URL: 'http://a.example' })).toMatch(/COOKIE_SECURE/);
  expect(start({ COOKIE_SECURE: 'true', APP_URL: 'https://a.example' })).toBe('ok');
});

test('sends email through Brevo without putting its content in errors', async () => {
  vi.stubEnv('MAIL_MODE', 'brevo');
  vi.stubEnv('BREVO_API_KEY', 'test-key');
  vi.stubEnv('MAIL_FROM', 'Secure Login <sender@example.com>');
  vi.resetModules();
  const fetch = vi.fn(async () => new Response('{}', { status: 201 }));
  vi.stubGlobal('fetch', fetch);
  const { sendMail } = await import('../src/services/mail.service.js');
  const message = { to: 'someone@example.com', subject: 'Reset', text: 'link#token=abc' };
  await sendMail(message);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://api.brevo.com/v3/smtp/email');
  expect(options.headers['api-key']).toBe('test-key');
  expect(JSON.parse(options.body)).toEqual({
    sender: { name: 'Secure Login', email: 'sender@example.com' }, to: [{ email: 'someone@example.com' }],
    subject: 'Reset', textContent: 'link#token=abc',
  });
  fetch.mockResolvedValueOnce(new Response('{}', { status: 401 }));
  await expect(sendMail(message)).rejects.toThrow(/^Brevo refused the email \(HTTP 401\)\.$/);
});

test('the website files on Vercel get the same protection headers as the API', async () => {
  const start = `
    const { createApp } = await import('./src/app.js');
    const server = createApp().listen(0, '127.0.0.1', async () => {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/health', { headers: { connection: 'close' } });
      console.log(JSON.stringify(Object.fromEntries(response.headers)));
      setTimeout(() => process.exit(0), 200);
    });`;
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', start], {
    cwd: backend, env: { ...process.env, NODE_ENV: 'production', COOKIE_SECURE: 'true', APP_URL: 'https://a.example' },
  });
  const actual = JSON.parse(output);
  const vercel = JSON.parse(fs.readFileSync(path.join(backend, '../vercel.json'), 'utf8'));
  for (const { key, value } of vercel.headers[0].headers) expect([key, actual[key.toLowerCase()]]).toEqual([key, value]);
});

test('request counts are shared between copies of the server and restart after the window', async () => {
  const { DatabaseStore } = await import('../src/services/rate-limit.service.js');
  const [one, two] = [new DatabaseStore('test'), new DatabaseStore('test')];
  one.init({ windowMs: 60_000 });
  two.init({ windowMs: 60_000 });
  const key = crypto.randomUUID();
  const hits = await Promise.all([one, two, one, two].map((store) => store.increment(key)));
  expect(Math.max(...hits.map((h) => h.totalHits))).toBe(4);
  await one.decrement(key);
  expect((await two.increment(key)).totalHits).toBe(4);
  const { query } = await import('../src/config/db.js');
  await query('UPDATE rate_limits SET resets_at = DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 SECOND) WHERE key_hash = ?', [one.hash(key)]);
  expect((await one.increment(key)).totalHits).toBe(1);
  await one.resetKey(key);
  expect((await one.increment(key)).totalHits).toBe(1);
});

test('forgot password says so when email is turned off', async () => {
  vi.stubEnv('MAIL_MODE', 'off');
  vi.resetModules();
  const { forgotPassword } = await import('../src/controllers/auth.controller.js');
  expect(() => forgotPassword({ input: { email: 'a@example.com' } }, {})).toThrow(/not available/);
});
