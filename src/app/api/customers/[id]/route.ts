import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requirePermission, handleRouteError, ApiError } from '@/lib/authz';
import { loadCustomer, serializeCustomer } from '@/lib/customers';
import { toMoneyString } from '@/lib/money';
import { updateCustomerSchema } from '@/lib/schemas/customer';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

/** Detail plus purchase history. The history is empty until Milestone 5 lands. */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requirePermission('VIEW_CUSTOMERS');
    const customer = await loadCustomer(params.id);

    const sales = await prisma.sale.findMany({
      where: { customerId: customer.id },
      include: {
        employee: { select: { id: true, name: true } },
        invoice: { select: { invoiceNumber: true } },
        _count: { select: { items: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    return NextResponse.json({
      customer: serializeCustomer(customer),
      sales: sales.map((sale) => ({
        id: sale.id,
        saleType: sale.saleType,
        total: toMoneyString(sale.total),
        itemCount: sale._count.items,
        employeeName: sale.employee.name,
        invoiceNumber: sale.invoice?.invoiceNumber ?? null,
        createdAt: sale.createdAt.toISOString()
      }))
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const session = await requirePermission('EDIT_CUSTOMER');
    const existing = await loadCustomer(params.id);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = updateCustomerSchema.parse(body);

    const customer = await prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.phone !== undefined ? { phone: data.phone } : {}),
          ...(data.businessName !== undefined
            ? { businessName: data.businessName.trim() ? data.businessName.trim() : null }
            : {}),
          ...(data.city !== undefined ? { city: data.city.trim() ? data.city.trim() : null } : {})
        }
      });

      await logActivity(
        {
          userId: session.userId,
          action: 'CUSTOMER_UPDATED',
          module: 'customers',
          objectType: 'Customer',
          objectId: updated.id,
          summary: `Updated customer ${updated.name}`
        },
        tx
      );

      return updated;
    });

    return NextResponse.json({ customer: serializeCustomer(customer) });
  } catch (err) {
    return handleRouteError(err);
  }
}
