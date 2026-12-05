import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { toMoneyString } from '@/lib/money';
import { requireSession, requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import {
  PRODUCT_INCLUDE,
  serializeProduct,
  costVisibility,
  assertBarcodeFree,
  uniqueConflictFromPrismaError
} from '@/lib/products';
import { createProductSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

/** Readable by any signed-in user: employees need the catalogue to make a sale. */
export async function GET(req: NextRequest) {
  try {
    const session = await requireSession();

    const { searchParams } = req.nextUrl;
    const q = searchParams.get('q')?.trim();
    const category = searchParams.get('category')?.trim();
    const status = searchParams.get('status')?.trim();

    const where: Prisma.ProductWhereInput = {
      // Archived products stay out of the default list so they cannot be sold by
      // accident, but remain reachable with ?status=ARCHIVED or ?status=ALL.
      ...(status === 'ALL' ? {} : { status: status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE' }),
      ...(category ? { category } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { sku: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } }
            ]
          }
        : {})
    };

    const products = await prisma.product.findMany({
      where,
      include: PRODUCT_INCLUDE,
      orderBy: { name: 'asc' }
    });

    return NextResponse.json({ products: products.map((p) => serializeProduct(p, costVisibility(session))) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: NextRequest) {
  let barcode: string | null | undefined;
  try {
    const admin = await requireAdmin();

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = createProductSchema.parse(body);
    barcode = data.barcode;

    const product = await prisma.$transaction(async (tx) => {
      await assertBarcodeFree(tx, data.barcode);

      const created = await tx.product.create({
        data: {
          name: data.name,
          sku: data.sku,
          category: data.category,
          description: data.description?.trim() ? data.description.trim() : null,
          imageUrl: data.imageUrl?.trim() ? data.imageUrl.trim() : null,
          unitPrice: new Prisma.Decimal(data.unitPrice),
          wholesalePrice: new Prisma.Decimal(data.wholesalePrice),
          costPrice: new Prisma.Decimal(data.costPrice),
          barcode: data.barcode ?? null,
          minStockLevel: data.minStockLevel
        },
        include: PRODUCT_INCLUDE
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'PRODUCT_CREATED',
          module: 'products',
          objectType: 'Product',
          objectId: created.id,
          summary: `Created product ${created.name} (${created.sku}) — unit ${toMoneyString(created.unitPrice)}, wholesale ${toMoneyString(created.wholesalePrice)}, cost ${created.costPrice ? toMoneyString(created.costPrice) : 'none'}${created.barcode ? `, barcode ${created.barcode}` : ''}`
        },
        tx
      );

      return created;
    });

    return NextResponse.json({ product: serializeProduct(product, costVisibility(admin)) }, { status: 201 });
  } catch (err) {
    const conflict = await uniqueConflictFromPrismaError(err, barcode);
    return handleRouteError(conflict ?? err);
  }
}
