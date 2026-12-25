import { attachDatabasePool } from '@vercel/functions';
import mysql from 'mysql2/promise';
import { databaseSsl } from './db-ssl.js';
import { env } from './env.js';

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  ssl: databaseSsl(env),
  connectionLimit: 10,
  // Closes connections after a minute without use, but only when maxIdle is below connectionLimit.
  maxIdle: 9,
  idleTimeout: 60_000,
  enableKeepAlive: true,
  timezone: 'Z',
  multipleStatements: false,
});

// On Vercel, closes idle connections before the function is paused. Does nothing elsewhere.
attachDatabasePool(pool.pool);

// All dates are stored and compared in UTC.
pool.pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

/** Runs a prepared statement. Values are always sent separately from the SQL. */
export async function query(sql, params = [], executor = pool) {
  const [result] = await executor.execute(sql, params);
  return result;
}

export async function queryOne(sql, params = [], executor = pool) {
  return (await query(sql, params, executor))[0] ?? null;
}

export async function withTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
