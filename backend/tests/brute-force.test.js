import { expect, test } from 'vitest';
import { createApp } from '../src/app.js';
import { query, queryOne } from '../src/config/db.js';
import { browser, createUser, loggedIn, uniqueEmail } from './helpers.js';

const WRONG = 'Wrong-Password-1';

test('locks an account after five wrong passwords, then unlocks after the wait', async () => {
  const user = await createUser();
  const client = await browser();
  const login = (password) => client.post('/auth/login', { email: user.email, password });
  for (let i = 0; i < 4; i += 1) await login(WRONG);
  expect((await queryOne('SELECT locked_until FROM users WHERE id = ?', [user.id])).locked_until).toBeNull();
  const fifth = await login(WRONG);
  expect((await queryOne('SELECT locked_until FROM users WHERE id = ?', [user.id])).locked_until).not.toBeNull();
  // The right password is refused with the same message, also from another network.
  const locked = await login(user.password);
  expect(locked.status).toBe(401);
  expect(locked.body).toEqual(fifth.body);
  expect((await (await browser()).post('/auth/login', { email: user.email, password: user.password })).status).toBe(401);
  await query('UPDATE users SET locked_until = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE id = ?', [user.id]);
  await loggedIn(user);
});

test('parallel guesses cannot pass the lockout', async () => {
  const user = await createUser();
  const client = await browser();
  await Promise.all(Array.from({ length: 8 }, () => client.post('/auth/login', { email: user.email, password: WRONG })));
  expect((await client.post('/auth/login', { email: user.email, password: user.password })).status).toBe(401);
});

test('blocks an address that fails across many accounts, using the database', async () => {
  const client = await browser();
  const attempt = (c = client) => c.post('/auth/login', { email: uniqueEmail(), password: WRONG });
  for (let i = 0; i < 4; i += 1) {
    expect((await Promise.all(Array.from({ length: 5 }, () => attempt()))).map((r) => r.status)).toEqual(Array(5).fill(401));
  }
  expect((await attempt()).status).toBe(429);
  expect((await attempt(await browser())).status).toBe(401);
});

test('the default request limits are active', async () => {
  const target = createApp({ trustProxy: 1 });
  const client = await browser({ target });
  const statuses = [];
  // Invalid bodies count as requests but never reach bcrypt.
  for (let i = 0; i < 31; i += 1) statuses.push((await client.post('/auth/login', {})).status);
  expect(statuses.slice(0, 30)).toEqual(Array(30).fill(400));
  expect(statuses[30]).toBe(429);
});

test('a stolen session cannot be used to guess the password', async () => {
  const user = await createUser();
  const client = await loggedIn(user, { target: createApp({ trustProxy: 1 }) });
  const guess = () => client.post('/2fa/setup', { password: WRONG });
  for (let i = 0; i < 10; i += 1) expect((await guess()).status).toBe(400);
  expect((await guess()).status).toBe(429);
});
