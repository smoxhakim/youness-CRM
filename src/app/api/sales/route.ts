import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSale } from '@/lib/saleEngine';
// TODO: import getServerSession + authOptions, and scopeToOwner from '@/lib/authz'

const cartItemSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPriceApplied: z.number().positive()
});

const createSaleSchema = z.object({
  saleType: z.enum(['UNIT', 'WHOLESALE']),
  customerId: z.string().uuid(),
  items: z.array(cartItemSchema).min(1),
  discount: z.number().nonnegative().optional()
});

export async function POST(req: NextRequest) {
  // TODO: get session, reject if unauthenticated
  const body = await req.json();
  const parsed = createSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  try {
    // TODO: employeeId should come from session.userId, never from client body
    const sale = await createSale({ ...parsed.data, employeeId: 'TODO' });
    return NextResponse.json(sale, { status: 201 });
  } catch (err) {
    // TODO: distinguish 409 stock-conflict from 500 generic error
    return NextResponse.json({ error: 'Sale failed' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  // TODO: parse ?employeeId=&saleType=&customerId=&from=&to=
  // TODO: scopeToOwner — employees only see their own sales, admin sees all
  return NextResponse.json({ sales: [] });
}
