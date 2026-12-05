import { afterAll, beforeAll, vi } from 'vitest';
import { assertTestDatabaseUrl } from '../scripts/testDbUrl';
import { getMockSession } from './authState';

// Second line of defence: vitest.config.ts already guards, but this file is
// what every test runs through, so re-check the URL the Prisma client will use.
assertTestDatabaseUrl(process.env.DATABASE_URL ?? '');

// Route handlers read the signed-in user through next-auth. Tests choose that
// user with signInAs(); authz.ts still re-reads role and status from the DB.
vi.mock('next-auth', () => ({
  getServerSession: vi.fn(async () => getMockSession())
}));

// authOptions pulls in bcrypt and the credentials provider; the mocked
// getServerSession above never looks at it.
vi.mock('@/lib/auth', () => ({ authOptions: {} }));

// PDF rendering and blob upload happen after the sale commits and are not under test.
vi.mock('@/lib/invoice/generate', () => ({
  generateAndStoreInvoicePdf: vi.fn(async () => 'mock://invoice.pdf')
}));

beforeAll(async () => {
  const { resetDatabase } = await import('./db');
  await resetDatabase();
});

afterAll(async () => {
  const { prisma } = await import('@/lib/prisma');
  await prisma.$disconnect();
});
