// Runs the portable MySQL in <project>/.mysql, bound to this computer only. Ctrl+C stops it.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const root = path.resolve(import.meta.dirname, '../..');
dotenv.config({ path: path.join(root, 'backend/.env'), quiet: true });
const { DB_PORT, DB_ADMIN_USER, DB_ADMIN_PASSWORD } = process.env;

const home = path.join(root, '.mysql');
const binary = process.platform === 'win32' ? 'bin/mysqld.exe' : 'bin/mysqld';
const base = [home, ...(fs.existsSync(home) ? fs.readdirSync(home).map((n) => path.join(home, n)) : [])].find((d) =>
  fs.existsSync(path.join(d, binary)),
);
if (!base) {
  console.error('MySQL was not found in the .mysql folder. See "Database" in README.md.');
  process.exit(1);
}
if (!/^[\w-]{20,}$/.test(DB_ADMIN_PASSWORD ?? '') || DB_ADMIN_USER !== 'root') {
  console.error('Run "npm run setup:env" first.');
  process.exit(1);
}

const mysqld = path.join(base, binary);
const data = path.join(root, '.mysql-data');
const common = ['--no-defaults', `--basedir=${base}`, `--datadir=${data}`, '--console'];

if (!fs.existsSync(data)) {
  console.log('First run: creating the database files. This takes about a minute.');
  const initFile = path.join(root, '.mysql-init.sql');
  // Sets the root password while the data is created, so it never runs without one.
  fs.writeFileSync(initFile, `ALTER USER 'root'@'localhost' IDENTIFIED BY '${DB_ADMIN_PASSWORD}';\n`, { mode: 0o600 });
  const result = spawnSync(mysqld, [...common, '--initialize-insecure', `--init-file=${initFile}`], { encoding: 'utf8' });
  fs.rmSync(initFile);
  if (result.status !== 0) {
    console.error(result.stderr || result.error);
    console.error('MySQL could not create its files. Delete the .mysql-data folder and try again.');
    process.exit(1);
  }
}

console.log(`Starting MySQL on 127.0.0.1:${DB_PORT}. Leave this window open.`);
const server = spawn(mysqld, [...common, `--port=${DB_PORT}`, '--bind-address=127.0.0.1', '--mysqlx=OFF'], { stdio: 'inherit' });
process.on('SIGINT', () => {}); // MySQL receives Ctrl+C itself and shuts down cleanly.
server.on('exit', (code) => process.exit(code ?? 0));
