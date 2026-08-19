import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { loadManageableEmployee } from '@/lib/employees';
import { resetPasswordSchema } from '@/lib/schemas/employee';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

/**
 * Sets a new password for an employee. There is no self-service reset in v1 —
 * the admin sets it and passes it on (PRD: no email sending in MVP).
 *
 * Known limit: this does not end sessions the employee already has. JWTs stay
 * valid for their 8h lifetime, so a reset alone does not lock someone out.
 * Deactivation is the revocation path that takes effect immediately, because
 * account status is re-read from the database on every request.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const existing = await loadManageableEmployee(params.id);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const { password } = resetPasswordSchema.parse(body);

    const passwordHash = await bcrypt.hash(password, 10);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: { passwordHash }
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'EMPLOYEE_PASSWORD_RESET',
          module: 'employees',
          objectType: 'User',
          objectId: existing.id,
          // The password itself is never logged, only that a reset happened.
          summary: `Reset password for ${existing.name} (${existing.email})`
        },
        tx
      );
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
