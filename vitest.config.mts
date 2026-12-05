import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { resolveTestDatabaseUrl } from './scripts/testDbUrl';

// Throws before any test is collected if the URL is not a *_test database.
const testDatabaseUrl = resolveTestDatabaseUrl();

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // One shared database: files must not truncate tables under each other.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      DATABASE_URL: testDatabaseUrl,
      DIRECT_URL: testDatabaseUrl,
      NEXTAUTH_SECRET: 'test-secret'
    }
  }
});
