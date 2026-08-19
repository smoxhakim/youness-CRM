import { NextRequest, NextResponse } from 'next/server';
import { requireSession, scopeToOwner, handleRouteError } from '@/lib/authz';
import { loadSale, serializeSale } from '@/lib/sales';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const session = await requireSession();
    const sale = await loadSale(params.id);

    // Employees may only open their own sales; admin sees everything.
    scopeToOwner(session, sale.employeeId);

    return NextResponse.json({ sale: serializeSale(sale) });
  } catch (err) {
    return handleRouteError(err);
  }
}
