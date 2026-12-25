// Writes backend/.env.railway: the variables to paste into the app service on Railway. Never changes an existing file.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const target = path.resolve(import.meta.dirname, '../.env.railway');
const secret = () => crypto.randomBytes(32).toString('base64');
// Railway replaces ${{...}} itself. "MySQL" is the name of the database service.
const text = `NODE_ENV=production
APP_URL=https://\${{RAILWAY_PUBLIC_DOMAIN}}
APP_ORIGINS=https://\${{RAILWAY_PUBLIC_DOMAIN}}
COOKIE_SECURE=true
CLIENT_IP_HEADER=X-Real-IP
DB_HOST=\${{MySQL.MYSQLHOST}}
DB_PORT=\${{MySQL.MYSQLPORT}}
DB_ADMIN_USER=\${{MySQL.MYSQLUSER}}
DB_ADMIN_PASSWORD=\${{MySQL.MYSQLPASSWORD}}
DB_SSL=private-network
DB_NAME=secure_login
DB_USER=login_app
DB_PASSWORD=${crypto.randomBytes(24).toString('base64url')}
JWT_SECRET=${secret()}
CSRF_SECRET=${secret()}
HASH_PEPPER=${secret()}
TOTP_ENCRYPTION_KEY=${secret()}
BCRYPT_COST=12
MAIL_MODE=file
`;
try {
  fs.writeFileSync(target, text, { mode: 0o600, flag: 'wx' });
  console.log('Created backend/.env.railway. Keep it private, and keep a copy: its keys decrypt the stored 2FA secrets.');
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  console.log('backend/.env.railway already exists, so it was left unchanged.');
}
