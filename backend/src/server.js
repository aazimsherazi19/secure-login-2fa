import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './config/db.js';
import { whenDatabaseIsUp } from './config/db-wait.js';
import { removeExpired } from './services/cleanup.service.js';

try {
  await whenDatabaseIsUp(() => pool.query('SELECT 1 FROM users LIMIT 1'));
} catch (error) {
  console.error(`Cannot use the database (${error.code}).`);
  console.error(
    /CERT|TLS|SSL|HANDSHAKE/.test(error.code ?? '')
      ? 'The TLS connection failed. Check DB_SSL and DB_SSL_CA in backend/.env.'
      : 'Check that MySQL is running and the DB_ settings are right, then run "npm run db:init".',
  );
  process.exit(1);
}

const cleanUp = () => removeExpired().catch((error) => console.error('[error] Cleanup failed', error.code));
await cleanUp();
// Expired rows are already refused everywhere, so this is only tidying. Twice a day lets a free database sleep.
setInterval(cleanUp, 12 * 60 * 60 * 1000).unref();

const server = createApp().listen(env.PORT, env.HOST, (error) => {
  if (error) {
    console.error(`Cannot listen on port ${env.PORT} (${error.code}).`);
    process.exit(1);
  }
  console.log(`API ready on port ${env.PORT}, website address ${env.APP_URL}`);
  if (env.NODE_ENV === 'production' && env.MAIL_MODE === 'file') {
    console.warn('MAIL_MODE is "file", so password reset emails are saved on the server and not sent.');
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
}
