/**
 * The one place that decides which database the test suite may touch.
 *
 * Tests truncate every table, so pointing them at the dev or production
 * database would wipe it. The guard refuses any database whose name does not
 * end in `_test`, whatever TEST_DATABASE_URL says. DATABASE_URL is deliberately
 * never read here: it is the dev database on a laptop and production on Vercel.
 */
export const DEFAULT_TEST_DATABASE_URL =
  'postgresql://crm:crm_dev_password@localhost:5432/wholesale_crm_test?schema=public';

export function resolveTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
  assertTestDatabaseUrl(url);
  return url;
}

export function assertTestDatabaseUrl(url: string): void {
  let dbName: string;
  try {
    dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
  } catch {
    throw new Error('Refusing to run tests: the test database URL is not a valid URL.');
  }
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against database "${dbName}". The test database name must end with "_test".`
    );
  }
}
