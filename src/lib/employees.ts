import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { AuthError, ApiError } from './authz';

export const EMPLOYEE_FIELDS = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true
} satisfies Prisma.UserSelect;

export type EmployeeRecord = Prisma.UserGetPayload<{ select: typeof EMPLOYEE_FIELDS }>;

/**
 * Loads a user the admin is allowed to manage through /api/employees.
 *
 * Super Admin accounts are off limits here, which does two jobs at once: it stops
 * an admin deactivating themselves and locking the whole business out of its own
 * system, and it keeps admin accounts from being edited through the employee
 * surface at all. Managing admins is deliberately not an MVP feature.
 */
export async function loadManageableEmployee(id: string): Promise<EmployeeRecord> {
  const employee = await prisma.user.findUnique({
    where: { id },
    select: EMPLOYEE_FIELDS
  });

  if (!employee) throw ApiError.notFound('Employee not found.');

  if (employee.role === 'SUPER_ADMIN') {
    throw AuthError.forbidden('Super Admin accounts cannot be managed here.');
  }

  return employee;
}
