import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const LOCAL_HOSTS = ['127.0.0.1', 'localhost', '::1'];
export const isLocalHost = (host) => LOCAL_HOSTS.includes(host);
// Railway carries traffic between these names inside encrypted WireGuard tunnels.
const isRailwayPrivateHost = (host) => /^[a-z0-9-]+\.railway\.internal$/i.test(host ?? '');

/** TLS options for mysql2, or undefined when the connection stays on this computer or inside Railway's encrypted network. */
export function databaseSsl({ DB_HOST, DB_SSL = 'off', DB_SSL_CA }) {
  if (DB_SSL === 'off') {
    // Password hashes and session records must not cross a network unencrypted.
    if (!isLocalHost(DB_HOST)) throw new Error('DB_SSL must be verify-full or verify-ca when DB_HOST is another computer.');
    return undefined;
  }
  if (DB_SSL === 'private-network') {
    if (!isRailwayPrivateHost(DB_HOST)) throw new Error('DB_SSL=private-network is only for a DB_HOST that ends with .railway.internal.');
    return undefined;
  }
  if (DB_SSL !== 'verify-full' && DB_SSL !== 'verify-ca') throw new Error('DB_SSL must be off, private-network, verify-ca or verify-full.');
  // Without the host name check, a certificate from any public authority would be accepted.
  if (DB_SSL === 'verify-ca' && !DB_SSL_CA) throw new Error("DB_SSL=verify-ca needs DB_SSL_CA, the provider's own CA file.");
  let ca;
  if (DB_SSL_CA) {
    try {
      ca = fs.readFileSync(path.resolve(root, DB_SSL_CA), 'utf8');
    } catch (error) {
      throw new Error(`Cannot read the DB_SSL_CA file (${error.code}).`);
    }
  }
  return {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
    // mysql2 skips the host name check unless this is set.
    verifyIdentity: DB_SSL === 'verify-full',
    ...(ca && { ca }),
  };
}
