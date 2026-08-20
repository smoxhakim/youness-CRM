import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, scopeToOwner, handleRouteError, ApiError } from '@/lib/authz';

export const dynamic = 'force-dynamic';

type Params = { params: { saleId: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireSession();

    const invoice = await prisma.invoice.findUnique({
      where: { saleId: params.saleId },
      include: { sale: { select: { employeeId: true } } }
    });

    if (!invoice) throw ApiError.notFound('This sale has no invoice.');

    // Employees may only see invoices for their own sales.
    scopeToOwner(session, invoice.sale.employeeId);

    return NextResponse.json({
      invoice: {
        invoiceNumber: invoice.invoiceNumber,
        generatedAt: invoice.generatedAt.toISOString(),
        // pdfUrl itself is never exposed: it points at storage that has no
        // access control of its own. Clients use the /pdf endpoint instead.
        ready: invoice.pdfUrl !== null,
        downloadUrl: `/api/invoices/${params.saleId}/pdf`
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
