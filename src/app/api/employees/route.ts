import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcrypt';
import { Prisma, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { EMPLOYEE_FIELDS } from '@/lib/employees';
import { createEmployeeSchema } from '@/lib/schemas/employee';

export const dynamic = 'force-dynamic';

/** List the full staff roster. Target businesses run 1-15 employees, so no pagination. */
export async function GET() {
  try {
    await requireAdmin();

    const employees = await prisma.user.findMany({
      select: EMPLOYEE_FIELDS,
      orderBy: [{ role: 'asc' }, { name: 'asc' }]
    });

    return NextResponse.json({ employees });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAdmin();

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });

    // .strict() means a body carrying `role` is rejected rather than ignored,
    // so there is no path for a caller to mint a second Super Admin here.
    const data = createEmployeeSchema.parse(body);
    const passwordHash = await bcrypt.hash(data.password, 10);

    const employee = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          phone: data.phone?.trim() ? data.phone.trim() : null,
          passwordHash,
          // Always EMPLOYEE. The only Super Admin comes from the seed script.
          role: UserRole.EMPLOYEE
        },
        select: EMPLOYEE_FIELDS
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'EMPLOYEE_CREATED',
          module: 'employees',
          objectType: 'User',
          objectId: created.id,
          summary: `Created employee ${created.name} (${created.email})`
        },
        tx
      );

      return created;
    });

    return NextResponse.json({ employee }, { status: 201 });
  } catch (err) {
    // Unique constraint on User.email — a friendlier 409 than a generic 500.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('An account with that email already exists.'));
    }
    return handleRouteError(err);
  }
}
