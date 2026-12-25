import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

dotenv.config({ quiet: true });

export default defineConfig({
  test: {
    globalSetup: './tests/global-setup.js',
    testTimeout: 60000,
    hookTimeout: 60000,
    maxWorkers: 4,
    env: { NODE_ENV: 'test', DB_NAME: process.env.DB_TEST_NAME ?? '', BCRYPT_COST: '10', COOKIE_SECURE: 'false' },
  },
});
