import { NextRequest, NextResponse } from 'next/server';
import { costVisibility } from '@/lib/products';
import { Prisma, type SaleType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { createSale } from '@/lib/saleEngine';
import { generateAndStoreInvoicePdf } from '@/lib/invoice/generate';
import {
  requirePermission,
  requireSession,
  resolveEmployeeScope,
  handleRouteError,
  ApiError
} from '@/lib/authz';
import { SALE_INCLUDE, loadSale, serializeSale } from '@/lib/sales';
import { createSaleSchema } from '@/lib/schemas/sale';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await requirePermission('CREATE_SALE');

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = createSaleSchema.parse(body);

    const saleId = await createSale({
      saleType: data.saleType,
      customerId: data.customerId,
      items: data.items,
      // Never from the body: the sale belongs to whoever is signed in.
      employeeId: session.userId
    });

    // The sale and its invoice number are already committed. Rendering the PDF
    // is best effort from here: if it fails, the invoice still exists and the
    // file is produced the first time someone opens it. Failing the request
    // would tell the employee the sale did not happen, which would be a lie.
    try {
      await generateAndStoreInvoicePdf(saleId);
    } catch (err) {
      console.error('[sales] invoice PDF generation failed, will retry on view:', err);
    }

    const sale = await loadSale(saleId);
    return NextResponse.json({ sale: serializeSale(sale, costVisibility(session)) }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = req.nextUrl;

    // Employees are pinned to their own sales no matter what the query asks for.
    const employeeId = resolveEmployeeScope(session, searchParams.get('employeeId'));

    const saleTypeParam = searchParams.get('saleType')?.trim();
    if (saleTypeParam && saleTypeParam !== 'UNIT' && saleTypeParam !== 'WHOLESALE') {
      throw ApiError.badRequest('saleType must be UNIT or WHOLESALE.');
    }
    const saleType = saleTypeParam as SaleType | undefined;

    const customerId = searchParams.get('customerId')?.trim();
    // Free-text search across the things a person actually remembers about a
    // sale: its invoice number, or who it was for.
    const q = searchParams.get('q')?.trim();
    // The invoice screen asks for this: sales made before invoicing existed have
    // no Invoice row, and listing them as "No invoice" with dead buttons is worse
    // than leaving them out.
    const hasInvoice = searchParams.get('hasInvoice') === 'true';

    const parseDate = (value: string | null, label: string) => {
      if (!value) return undefined;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw ApiError.badRequest(`${label} is not a valid date.`);
      return date;
    };
    const from = parseDate(searchParams.get('from'), 'from');
    const to = parseDate(searchParams.get('to'), 'to');

    const where: Prisma.SaleWhereInput = {
      ...(employeeId ? { employeeId } : {}),
      ...(saleType ? { saleType } : {}),
      ...(customerId ? { customerId } : {}),
      ...(hasInvoice ? { invoice: { isNot: null } } : {}),
      ...(q
        ? {
            OR: [
              { invoice: { invoiceNumber: { contains: q, mode: 'insensitive' } } },
              { customer: { name: { contains: q, mode: 'insensitive' } } },
              { customer: { businessName: { contains: q, mode: 'insensitive' } } }
            ]
          }
        : {}),
      ...(from || to
        ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
        : {})
    };

    const [sales, aggregate] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: SALE_INCLUDE,
        orderBy: { createdAt: 'desc' },
        take: 100
      }),
      prisma.sale.aggregate({ where, _sum: { total: true }, _count: true })
    ]);

    return NextResponse.json({
      sales: sales.map((s) => serializeSale(s, costVisibility(session))),
      summary: {
        count: aggregate._count,
        total: aggregate._sum.total ? aggregate._sum.total.toFixed(2) : '0.00'
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
