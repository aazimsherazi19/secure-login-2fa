import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import tls from 'node:tls';
import mysql from 'mysql2/promise';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { databaseSsl } from '../src/config/db-ssl.js';

// Speaks only the first bytes of the MySQL protocol, then switches to TLS. It records whether the
// client went on to send its login over TLS, which is the moment a wrong server would learn something.
let folder;
const servers = [];
const openssl = ['openssl', 'C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe']
  .find((command) => { try { execFileSync(command, ['version'], { stdio: 'pipe' }); return true; } catch { return false; } });

function certificate(name, host) {
  const file = (extension) => path.join(folder, `${name}.${extension}`);
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', `/CN=${host}`,
    '-addext', `subjectAltName=DNS:${host}`, '-keyout', file('key'), '-out', file('pem')],
  { stdio: 'pipe', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
  return { key: fs.readFileSync(file('key')), cert: fs.readFileSync(file('pem')), caFile: file('pem') };
}

function greeting() {
  const flags = 0x00080000 | 0x00008000 | 0x00000800 | 0x00000200; // plugin auth, secure connection, SSL, protocol 4.1
  const body = Buffer.concat([
    Buffer.from([10]), Buffer.from('8.4.0\0'), Buffer.from([1, 0, 0, 0]), Buffer.from('12345678\0'),
    Buffer.from([flags & 255, (flags >> 8) & 255, 45, 2, 0, (flags >> 16) & 255, (flags >> 24) & 255, 21]),
    Buffer.alloc(10), Buffer.from('123456789012\0'), Buffer.from('caching_sha2_password\0'),
  ]);
  return Buffer.concat([Buffer.from([body.length, 0, 0, 0]), body]);
}

async function start({ key, cert }) {
  const seen = { login: false };
  const server = net.createServer((socket) => {
    socket.on('error', () => {});
    socket.write(greeting());
    // Take exactly the 36-byte TLS request. The TLS greeting may already be waiting behind it.
    socket.on('readable', function onRequest() {
      if (!socket.read(36)) return;
      socket.off('readable', onRequest);
      const secure = new tls.TLSSocket(socket, { isServer: true, key, cert });
      secure.on('error', () => {});
      secure.once('data', () => { seen.login = true; secure.destroy(); });
    });
  });
  servers.push(server);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { port: server.address().port, seen };
}

async function connect(server, settings) {
  const error = await mysql
    .createConnection({ host: 'localhost', port: server.port, user: 'x', password: 'x', connectTimeout: 3000, ssl: databaseSsl({ DB_HOST: 'localhost', ...settings }) })
    .then((c) => { c.destroy(); return null; }, (e) => e);
  return { login: server.seen.login, code: error?.code };
}

let good;
let otherName;
beforeAll(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'db-tls-'));
  good = certificate('good', 'localhost');
  otherName = certificate('other', 'db.example.com');
});
afterAll(() => {
  servers.forEach((server) => server.close());
  fs.rmSync(folder, { recursive: true, force: true });
});

test('refuses an unencrypted connection to another computer', () => {
  expect(() => databaseSsl({ DB_HOST: 'db.example.com', DB_SSL: 'off' })).toThrow(/DB_SSL/);
  expect(() => databaseSsl({ DB_HOST: 'db.example.com' })).toThrow(/DB_SSL/);
  expect(() => databaseSsl({ DB_HOST: 'db.example.com', DB_SSL: 'verify-ca' })).toThrow(/DB_SSL_CA/);
  expect(databaseSsl({ DB_HOST: '127.0.0.1', DB_SSL: 'off' })).toBeUndefined();
});

test('sends the login only to a server with a trusted certificate', async () => {
  expect((await connect(await start(good), { DB_SSL: 'verify-full', DB_SSL_CA: good.caFile })).login).toBe(true);
  const untrusted = await connect(await start(good), { DB_SSL: 'verify-full' });
  expect(untrusted.login).toBe(false);
  const wrongCa = await connect(await start(good), { DB_SSL: 'verify-full', DB_SSL_CA: otherName.caFile });
  expect(wrongCa.login).toBe(false);
});

test('verify-full also checks the host name, verify-ca does not', async () => {
  const settings = { DB_SSL_CA: otherName.caFile };
  expect((await connect(await start(otherName), { DB_SSL: 'verify-full', ...settings })).login).toBe(false);
  expect((await connect(await start(otherName), { DB_SSL: 'verify-ca', ...settings })).login).toBe(true);
});
