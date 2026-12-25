import mysql from 'mysql2/promise';
import { databaseSsl } from '../src/config/db-ssl.js';

/** Empties the test database once. Each test then uses its own email and IP address, so files can run in parallel. */
export default async function setup() {
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_TEST_NAME } = process.env;
  if (!DB_TEST_NAME?.endsWith('_test')) throw new Error('DB_TEST_NAME must end with _test, because the tests delete its rows.');
  const db = await mysql.createConnection({
    host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, database: DB_TEST_NAME,
    ssl: databaseSsl(process.env),
  });
  await db.query('DELETE FROM login_attempts');
  await db.query('DELETE FROM rate_limits');
  await db.query('DELETE FROM users'); // The other tables follow through ON DELETE CASCADE.
  await db.end();
}
