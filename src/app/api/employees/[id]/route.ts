import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { EMPLOYEE_FIELDS, loadManageableEmployee } from '@/lib/employees';
import { updateEmployeeSchema } from '@/lib/schemas/employee';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireAdmin();
    const employee = await loadManageableEmployee(params.id);
    return NextResponse.json({ employee });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const existing = await loadManageableEmployee(params.id);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = updateEmployeeSchema.parse(body);

    const employee = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.email !== undefined ? { email: data.email } : {}),
          ...(data.phone !== undefined ? { phone: data.phone.trim() ? data.phone.trim() : null } : {})
        },
        select: EMPLOYEE_FIELDS
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'EMPLOYEE_UPDATED',
          module: 'employees',
          objectType: 'User',
          objectId: updated.id,
          summary: `Updated employee ${updated.name} (${updated.email})`
        },
        tx
      );

      return updated;
    });

    return NextResponse.json({ employee });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('An account with that email already exists.'));
    }
    return handleRouteError(err);
  }
}
