import { NextRequest, NextResponse } from 'next/server';
import { UserStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError } from '@/lib/authz';
import { EMPLOYEE_FIELDS, loadManageableEmployee } from '@/lib/employees';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function POST(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const existing = await loadManageableEmployee(params.id);

    // Idempotent: repeating the call is a no-op rather than an error, and does
    // not spam the audit log with entries that changed nothing.
    if (existing.status === UserStatus.INACTIVE) {
      return NextResponse.json({ employee: existing, changed: false });
    }

    const employee = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: existing.id },
        data: { status: UserStatus.INACTIVE },
        select: EMPLOYEE_FIELDS
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'EMPLOYEE_DEACTIVATED',
          module: 'employees',
          objectType: 'User',
          objectId: updated.id,
          summary: `Deactivated employee ${updated.name} (${updated.email})`
        },
        tx
      );

      return updated;
    });

    return NextResponse.json({ employee, changed: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
