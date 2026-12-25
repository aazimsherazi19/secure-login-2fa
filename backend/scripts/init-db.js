// Creates the application and test databases, and a limited account for the application.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import { databaseSsl, isLocalHost } from '../src/config/db-ssl.js';
import { whenDatabaseIsUp } from '../src/config/db-wait.js';

const root = path.resolve(import.meta.dirname, '..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });
const { DB_HOST, DB_PORT, DB_NAME, DB_TEST_NAME, DB_PASSWORD, DB_ADMIN_USER, DB_ADMIN_PASSWORD } = process.env;
let { DB_USER } = process.env;

const blank = ['DB_HOST', 'DB_PORT', 'DB_ADMIN_USER', 'DB_ADMIN_PASSWORD'].filter((name) => !process.env[name]);
if (blank.length) {
  console.error(`Fill in ${blank.join(', ')} in backend/.env first.`);
  process.exit(1);
}

// A deployed copy leaves DB_TEST_NAME out, because the tests do not run there.
const databases = [DB_NAME, DB_TEST_NAME].filter(Boolean);
for (const name of [DB_NAME, ...databases, DB_USER]) {
  if (!/^[\w.]+$/.test(name ?? '')) throw new Error('DB_NAME, DB_TEST_NAME and DB_USER may contain only letters, digits and _.');
}
if (!DB_PASSWORD) throw new Error('DB_PASSWORD is empty. Run "npm run setup:env" first.');

const ssl = databaseSsl(process.env);
let connection;
try {
  connection = await whenDatabaseIsUp(() => mysql.createConnection({
    host: DB_HOST, port: Number(DB_PORT), user: DB_ADMIN_USER, password: DB_ADMIN_PASSWORD, multipleStatements: true, ssl,
  }));
} catch (error) {
  console.error(`Cannot connect to MySQL at ${DB_HOST}:${DB_PORT} as ${DB_ADMIN_USER} (${error.code ?? error.message}).`);
  process.exit(1);
}

const schema = fs.readFileSync(path.join(root, 'database/schema.sql'), 'utf8');
// TiDB Cloud Starter requires its own prefix, such as 3pTAoNNegb47Uc8, on every account name.
const prefix = DB_ADMIN_USER.match(/^(\w+)\.\w+$/)?.[1];
if (prefix && !DB_USER.startsWith(`${prefix}.`)) {
  DB_USER = `${prefix}.${DB_USER.split('.').at(-1)}`;
  const envFile = path.join(root, '.env');
  fs.writeFileSync(envFile, fs.readFileSync(envFile, 'utf8').replace(/^DB_USER=.*$/m, `DB_USER=${DB_USER}`));
  console.log(`Set DB_USER=${DB_USER} in backend/.env, because this server requires the prefix.`);
}
for (const name of databases) {
  await connection.query(schema.replaceAll('secure_login', name));
  console.log(`Database ${name} is ready.`);
}
const local = isLocalHost(DB_HOST);
// A cloud server sees the public address of whichever computer connects, so the account cannot be tied to one host.
for (const host of local ? ['localhost', '127.0.0.1'] : ['%']) {
  await connection.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [DB_USER, host, DB_PASSWORD]);
  await connection.query(`ALTER USER ?@? IDENTIFIED BY ? REQUIRE ${ssl ? 'SSL' : 'NONE'}`, [DB_USER, host, DB_PASSWORD]);
  for (const name of databases) {
    await connection.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON \`${name}\`.* TO ?@?`, [DB_USER, host]);
  }
}
await connection.end();
console.log(`Account ${DB_USER} can read and write rows, and nothing else.`);
