const STARTING = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'PROTOCOL_CONNECTION_LOST']);

/** On Railway the database can still be starting or waking up when the app does. Elsewhere this tries once. */
export async function whenDatabaseIsUp(work, { attempts = process.env.DB_SSL === 'private-network' ? 15 : 1, delay = 2000 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= attempts || !STARTING.has(error.code)) throw error;
      await new Promise((resolve) => { setTimeout(resolve, delay); });
    }
  }
}
