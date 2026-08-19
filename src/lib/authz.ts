import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { ZodError } from 'zod';
import type { UserRole, UserStatus } from '@prisma/client';
import { authOptions } from './auth';
import { prisma } from './prisma';

export type Session = {
  userId: string;
  role: UserRole;
};

/**
 * Thrown by the guards below and translated to a real HTTP response by
 * `handleRouteError`. Route handlers never build 401/403 responses by hand.
 */
export class AuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }

  static unauthenticated() {
    return new AuthError(401, 'UNAUTHENTICATED', 'You must be signed in.');
  }

  static forbidden(message = 'You do not have access to this resource.') {
    return new AuthError(403, 'FORBIDDEN', message);
  }
}

/** Non-auth failures a route wants mapped to a specific status (404, 409, 422...). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }

  static notFound(message = 'Not found.') {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  static badRequest(message: string) {
    return new ApiError(400, 'BAD_REQUEST', message);
  }

  static conflict(message: string) {
    return new ApiError(409, 'CONFLICT', message);
  }
}

/* -------------------------------------------------------------------------- */
/* Permissions                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The fixed v1 employee permission set from the PRD: create sales (own), view
 * own sales, read products/inventory, view/create/edit customers. No permission
 * matrix in v1 — Super Admin implicitly has everything.
 */
export const EMPLOYEE_PERMISSIONS = [
  'CREATE_SALE',
  'VIEW_OWN_SALES',
  'VIEW_PRODUCTS',
  'VIEW_INVENTORY',
  'VIEW_CUSTOMERS',
  'CREATE_CUSTOMER',
  'EDIT_CUSTOMER',
  'VIEW_OWN_INVOICES',
  'VIEW_SETTINGS'
] as const;

export type Permission = (typeof EMPLOYEE_PERMISSIONS)[number];

export function isAdmin(session: Session | null): boolean {
  return session?.role === 'SUPER_ADMIN';
}

/** Whether the fixed employee role may perform an action. Admins bypass this. */
export function canEmployee(action: Permission): boolean {
  return (EMPLOYEE_PERMISSIONS as readonly string[]).includes(action);
}

export function can(session: Session | null, action: Permission): boolean {
  if (!session) return false;
  if (isAdmin(session)) return true;
  return canEmployee(action);
}

/* -------------------------------------------------------------------------- */
/* Guards                                                                      */
/* -------------------------------------------------------------------------- */

export type ActiveUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  status: UserStatus;
};

/** JWT claims only — identity as the cookie asserts it, with no DB round trip. */
async function getTokenSession(): Promise<Session | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return { userId: session.user.id, role: session.user.role };
}

/**
 * The authoritative session check: the JWT identifies the user, the database
 * decides whether they may still act.
 *
 * A JWT stays valid for its full 8h lifetime, so trusting its claims alone would
 * let a just-deactivated employee keep working until it expired, and would honour
 * a role that has since changed. PRD section 29 requires an inactive account to
 * lose access, so status and role are both re-read from the database here.
 *
 * Middleware cannot do this (edge runtime, no DB), which is why it is documented
 * as a first line of defence rather than the enforcement point.
 */
export async function getActiveUser(): Promise<ActiveUser | null> {
  const token = await getTokenSession();
  if (!token) return null;

  const user = await prisma.user.findUnique({
    where: { id: token.userId },
    select: { id: true, name: true, email: true, phone: true, role: true, status: true }
  });

  if (!user || user.status !== 'ACTIVE') return null;
  return user;
}

/** Never trusts client-sent ids; role is the database's value, not the token's. */
export async function getSession(): Promise<Session | null> {
  const user = await getActiveUser();
  if (!user) return null;
  return { userId: user.id, role: user.role };
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw AuthError.unauthenticated();
  return session;
}

/** Use at the top of every Admin-only route handler. */
export async function requireAdmin(): Promise<Session> {
  const session = await requireSession();
  assertAdmin(session);
  return session;
}

export async function requirePermission(action: Permission): Promise<Session> {
  const session = await requireSession();
  if (!can(session, action)) {
    throw AuthError.forbidden(`Your role cannot perform this action (${action}).`);
  }
  return session;
}

export function assertAdmin(session: Session | null): asserts session is Session {
  if (!session) throw AuthError.unauthenticated();
  if (session.role !== 'SUPER_ADMIN') {
    throw AuthError.forbidden('Super Admin access only.');
  }
}

/**
 * Ensures a resource's owner matches the session user, unless the session is
 * Admin. Used by /api/sales, /api/invoices/:saleId and friends.
 */
export function scopeToOwner(session: Session | null, ownerId: string): void {
  if (!session) throw AuthError.unauthenticated();
  if (session.role === 'SUPER_ADMIN') return;
  if (session.userId !== ownerId) {
    throw AuthError.forbidden('This record belongs to another employee.');
  }
}

/**
 * Resolves the employeeId a list query should filter by. Admins may filter by
 * any employee (or none); employees are always pinned to themselves regardless
 * of what the query string asks for.
 */
export function resolveEmployeeScope(
  session: Session,
  requestedEmployeeId?: string | null
): string | undefined {
  if (session.role === 'SUPER_ADMIN') return requestedEmployeeId ?? undefined;
  return session.userId;
}

/* -------------------------------------------------------------------------- */
/* Error translation                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Next.js signals redirect(), notFound() and dynamic-rendering internally by
 * THROWING. A catch-all must re-throw those or it converts framework control
 * flow into a bogus 500.
 */
const NEXT_CONTROL_FLOW_DIGESTS = ['NEXT_REDIRECT', 'NEXT_NOT_FOUND', 'DYNAMIC_SERVER_USAGE'];

function isNextControlFlow(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return (
    typeof digest === 'string' &&
    NEXT_CONTROL_FLOW_DIGESTS.some((d) => digest === d || digest.startsWith(`${d};`))
  );
}

export function handleRouteError(err: unknown): NextResponse {
  if (isNextControlFlow(err)) throw err;

  if (err instanceof AuthError || err instanceof ApiError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: 'Invalid request.', code: 'VALIDATION_FAILED', details: err.flatten() },
      { status: 400 }
    );
  }

  console.error('[api] unhandled error:', err);
  return NextResponse.json(
    { error: 'Something went wrong.', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
