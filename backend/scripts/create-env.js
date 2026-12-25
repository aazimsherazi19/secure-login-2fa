// Creates backend/.env with fresh random secrets. Never changes an existing file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const target = path.join(root, '.env');
if (fs.existsSync(target)) {
  console.log('backend/.env already exists, so it was left unchanged.');
} else {
  const generated = {
    DB_PASSWORD: () => crypto.randomBytes(24).toString('base64url'),
    DB_ADMIN_PASSWORD: () => crypto.randomBytes(24).toString('base64url'),
  };
  for (const name of ['JWT_SECRET', 'CSRF_SECRET', 'HASH_PEPPER', 'TOTP_ENCRYPTION_KEY']) {
    generated[name] = () => crypto.randomBytes(32).toString('base64');
  }
  const text = fs
    .readFileSync(path.join(root, '.env.example'), 'utf8')
    .replace(/^(\w+)=\r?$/gm, (line, name) => (generated[name] ? `${name}=${generated[name]()}` : line));
  fs.writeFileSync(target, text, { mode: 0o600, flag: 'wx' });
  console.log('Created backend/.env with random secrets.');
  console.log('Using your own MySQL server? Set DB_PORT, DB_ADMIN_USER and DB_ADMIN_PASSWORD in it.');
}
