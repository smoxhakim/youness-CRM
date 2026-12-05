/**
 * Creates the test database if it is missing and applies every migration.
 * `prisma migrate deploy` creates the database itself when it does not exist.
 *
 *   npm run test:db
 */
import { execSync } from 'node:child_process';
import { resolveTestDatabaseUrl } from './testDbUrl';

const url = resolveTestDatabaseUrl();

execSync('npx prisma migrate deploy', {
  stdio: 'inherit',
  // Both URLs point at the test database: the schema's directUrl is what
  // migrations use, and it must not fall back to the dev database from .env.
  env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url }
});
