import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requirePermission, handleRouteError, ApiError } from '@/lib/authz';
import { serializeCustomer } from '@/lib/customers';
import { createCustomerSchema } from '@/lib/schemas/customer';

export const dynamic = 'force-dynamic';

/**
 * Customers are readable and writable by employees too — recording a wholesale
 * sale to a new shop is the moment a customer record gets created, and that
 * happens at the counter, not at a desk (PRD fixed employee permission set).
 */
export async function GET(req: NextRequest) {
  try {
    await requirePermission('VIEW_CUSTOMERS');

    const q = req.nextUrl.searchParams.get('q')?.trim();

    const where: Prisma.CustomerWhereInput = q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q, mode: 'insensitive' } },
            { businessName: { contains: q, mode: 'insensitive' } },
            { city: { contains: q, mode: 'insensitive' } }
          ]
        }
      : {};

    const customers = await prisma.customer.findMany({
      where,
      orderBy: [{ lastPurchaseAt: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
      take: 200
    });

    return NextResponse.json({ customers: customers.map(serializeCustomer) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requirePermission('CREATE_CUSTOMER');

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = createCustomerSchema.parse(body);

    const customer = await prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          name: data.name,
          phone: data.phone,
          businessName: data.businessName?.trim() ? data.businessName.trim() : null,
          city: data.city?.trim() ? data.city.trim() : null
        }
      });

      await logActivity(
        {
          userId: session.userId,
          action: 'CUSTOMER_CREATED',
          module: 'customers',
          objectType: 'Customer',
          objectId: created.id,
          summary: `Created customer ${created.name}${created.businessName ? ` (${created.businessName})` : ''}`
        },
        tx
      );

      return created;
    });

    return NextResponse.json({ customer: serializeCustomer(customer) }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
