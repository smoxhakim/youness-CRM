import type { UserRole } from '@prisma/client';

export type Session = {
  userId: string;
  role: UserRole;
};

/**
 * Throws if the session is not a Super Admin.
 * Call this at the top of every admin-only route handler.
 */
export function assertAdmin(session: Session | null): asserts session is Session {
  // TODO: throw a typed AuthError (401/403) instead of generic Error
  if (!session) throw new Error('Unauthenticated');
  if (session.role !== 'SUPER_ADMIN') throw new Error('Forbidden: admin only');
}

/**
 * Ensures a resource's ownerId matches the session user, unless the session is Admin.
 * Use for /api/sales, /api/invoices/:saleId, etc.
 */
export function scopeToOwner(session: Session | null, ownerId: string): void {
  // TODO: throw 401/403 consistently with assertAdmin
  if (!session) throw new Error('Unauthenticated');
  if (session.role === 'SUPER_ADMIN') return;
  if (session.userId !== ownerId) throw new Error('Forbidden: not your resource');
}

/**
 * Fixed employee permission set (v1, no matrix UI).
 * Returns whether the given action is allowed for the role.
 */
export function canEmployee(action: 'CREATE_SALE' | 'VIEW_OWN_SALES' | 'VIEW_PRODUCTS' | 'VIEW_CUSTOMERS' | 'CREATE_CUSTOMER'): boolean {
  // TODO: expand as needed; admins bypass this entirely via assertAdmin checks
  const allowed = ['CREATE_SALE', 'VIEW_OWN_SALES', 'VIEW_PRODUCTS', 'VIEW_CUSTOMERS', 'CREATE_CUSTOMER'];
  return allowed.includes(action);
}
