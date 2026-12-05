import { NextRequest, NextResponse } from 'next/server';
import { costVisibility } from '@/lib/products';
import { prisma } from '@/lib/prisma';
import { requireSession, handleRouteError } from '@/lib/authz';
import { VARIANT_WITH_PRODUCT, serializeInventoryRow } from '@/lib/inventory';

export const dynamic = 'force-dynamic';

/** Readable by any signed-in user; employees need stock levels to sell. */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const { searchParams } = req.nextUrl;
    const lowStockOnly = searchParams.get('lowStock') === 'true';
    const includeArchived = searchParams.get('includeArchived') === 'true';

    const variants = await prisma.productVariant.findMany({
      where: includeArchived ? {} : { product: { status: 'ACTIVE' } },
      include: VARIANT_WITH_PRODUCT,
      orderBy: [{ product: { name: 'asc' } }, { variantLabel: 'asc' }]
    });

    const rows = variants.map((v) => serializeInventoryRow(v, costVisibility(session)));

    // Low stock compares two columns (currentStock vs the product's
    // minStockLevel), which Prisma cannot express in a where clause. Filtering
    // in app is fine at the catalogue size this product targets; revisit with
    // raw SQL if a shop ever carries tens of thousands of variants.
    const filtered = lowStockOnly
      ? rows.filter((row) => row.status === 'LOW_STOCK' || row.status === 'OUT_OF_STOCK')
      : rows;

    return NextResponse.json({
      inventory: filtered,
      counts: {
        total: rows.length,
        lowStock: rows.filter((r) => r.status === 'LOW_STOCK').length,
        outOfStock: rows.filter((r) => r.status === 'OUT_OF_STOCK').length
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
