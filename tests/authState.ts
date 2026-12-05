import type { UserRole } from '@prisma/client';

type MockSession = { user: { id: string; role: UserRole } } | null;

let current: MockSession = null;

/** What next-auth's getServerSession returns for the rest of the test. */
export function signInAs(user: { id: string; role: UserRole } | null): void {
  current = user ? { user: { id: user.id, role: user.role } } : null;
}

export function getMockSession(): MockSession {
  return current;
}
