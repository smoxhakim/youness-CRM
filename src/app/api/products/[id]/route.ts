import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireSession, requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { PRODUCT_INCLUDE, loadProduct, serializeProduct } from '@/lib/products';
import { updateProductSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    await requireSession();
    const product = await loadProduct(params.id);
    return NextResponse.json({ product: serializeProduct(product) });
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const existing = await loadProduct(params.id);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = updateProductSchema.parse(body);

    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: existing.id },
        data: {
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.sku !== undefined ? { sku: data.sku } : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.description !== undefined
            ? { description: data.description.trim() ? data.description.trim() : null }
            : {}),
          ...(data.imageUrl !== undefined
            ? { imageUrl: data.imageUrl.trim() ? data.imageUrl.trim() : null }
            : {}),
          ...(data.unitPrice !== undefined
            ? { unitPrice: new Prisma.Decimal(data.unitPrice) }
            : {}),
          ...(data.wholesalePrice !== undefined
            ? { wholesalePrice: new Prisma.Decimal(data.wholesalePrice) }
            : {}),
          ...(data.minStockLevel !== undefined ? { minStockLevel: data.minStockLevel } : {}),
          ...(data.status !== undefined ? { status: data.status } : {})
        },
        include: PRODUCT_INCLUDE
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'PRODUCT_UPDATED',
          module: 'products',
          objectType: 'Product',
          objectId: updated.id,
          summary: `Updated product ${updated.name} (${updated.sku})`
        },
        tx
      );

      return updated;
    });

    return NextResponse.json({ product: serializeProduct(product) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('A product with that SKU already exists.'));
    }
    return handleRouteError(err);
  }
}

/**
 * Archive, never hard-delete. Sale items reference products forever, so removing
 * a row would tear a hole in past invoices and the audit trail.
 */
export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const existing = await loadProduct(params.id);

    if (existing.status === 'ARCHIVED') {
      return NextResponse.json({ product: serializeProduct(existing), changed: false });
    }

    const product = await prisma.$transaction(async (tx) => {
      const archived = await tx.product.update({
        where: { id: existing.id },
        data: { status: 'ARCHIVED' },
        include: PRODUCT_INCLUDE
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'PRODUCT_ARCHIVED',
          module: 'products',
          objectType: 'Product',
          objectId: archived.id,
          summary: `Archived product ${archived.name} (${archived.sku})`
        },
        tx
      );

      return archived;
    });

    return NextResponse.json({ product: serializeProduct(product), changed: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
