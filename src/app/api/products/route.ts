import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireSession, requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { PRODUCT_INCLUDE, serializeProduct } from '@/lib/products';
import { createProductSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

/** Readable by any signed-in user: employees need the catalogue to make a sale. */
export async function GET(req: NextRequest) {
  try {
    await requireSession();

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

    return NextResponse.json({ products: products.map(serializeProduct) });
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
    const data = createProductSchema.parse(body);

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          name: data.name,
          sku: data.sku,
          category: data.category,
          description: data.description?.trim() ? data.description.trim() : null,
          imageUrl: data.imageUrl?.trim() ? data.imageUrl.trim() : null,
          unitPrice: new Prisma.Decimal(data.unitPrice),
          wholesalePrice: new Prisma.Decimal(data.wholesalePrice),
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
          summary: `Created product ${created.name} (${created.sku})`
        },
        tx
      );

      return created;
    });

    return NextResponse.json({ product: serializeProduct(product) }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('A product with that SKU already exists.'));
    }
    return handleRouteError(err);
  }
}
