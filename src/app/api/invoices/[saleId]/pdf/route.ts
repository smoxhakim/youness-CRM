import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSession, scopeToOwner, handleRouteError, ApiError } from '@/lib/authz';
import { getInvoicePdf } from '@/lib/invoice/generate';

export const dynamic = 'force-dynamic';

type Params = { params: { saleId: string } };

/**
 * Streams the PDF rather than redirecting to storage.
 *
 * A redirect would hand out a storage URL that carries no access control of its
 * own, so anyone with the link could read a customer's invoice. Streaming keeps
 * the session check in front of the bytes on every request.
 */
export async function GET(req: NextRequest, { params }: Params) {
  try {
    const session = await requireSession();

    const invoice = await prisma.invoice.findUnique({
      where: { saleId: params.saleId },
      include: { sale: { select: { employeeId: true } } }
    });
    if (!invoice) throw ApiError.notFound('This sale has no invoice.');

    scopeToOwner(session, invoice.sale.employeeId);

    const { pdf, invoiceNumber } = await getInvoicePdf(params.saleId);

    // ?download=1 forces a save dialog; without it the browser previews inline.
    const disposition = req.nextUrl.searchParams.get('download') === '1' ? 'attachment' : 'inline';

    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.length),
        'Content-Disposition': `${disposition}; filename="${invoiceNumber}.pdf"`,
        // Never cached, not even in the browser. The shop shares devices: a
        // cached copy would be served to the next person who signs in on the
        // same browser without ever reaching the ownership check above.
        'Cache-Control': 'private, no-store'
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
