// Entry point on Vercel, which runs the whole API as one function. On a normal server, backend/src/server.js is used.
import { waitUntil } from '../backend/src/utils/background.js';

const site = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
process.env.APP_URL ??= site;
process.env.APP_ORIGINS ??= site;

// Imported after the settings above, because they are read once at import.
const { createApp } = await import('../backend/src/app.js');
const { removeExpired } = await import('../backend/src/services/cleanup.service.js');
const app = createApp();

let cleaned = false;
export default function handler(req, res) {
  if (!cleaned) {
    // Once for each copy of the function. Expired rows are already refused everywhere, so this is only tidying.
    cleaned = true;
    waitUntil(removeExpired().catch((error) => console.error('[error] Cleanup failed', error.code)));
  }
  return app(req, res);
}
