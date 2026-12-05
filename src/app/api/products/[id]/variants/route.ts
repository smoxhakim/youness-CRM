import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { PRODUCT_INCLUDE, loadProduct, serializeProduct, costVisibility } from '@/lib/products';
import { createVariantSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const product = await loadProduct(params.id);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = createVariantSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: {
          productId: product.id,
          variantLabel: data.variantLabel,
          currentStock: data.initialStock
        }
      });

      // Opening stock is a stock movement like any other. Without this row the
      // variant would start with units that no movement in the log accounts for,
      // and the ledger would never reconcile against the physical count.
      if (data.initialStock > 0) {
        await tx.stockMovement.create({
          data: {
            variantId: variant.id,
            type: 'ADD',
            quantityChange: data.initialStock,
            reason: 'Opening stock',
            performedByUserId: admin.userId
          }
        });
      }

      await logActivity(
        {
          userId: admin.userId,
          action: 'VARIANT_CREATED',
          module: 'inventory',
          objectType: 'ProductVariant',
          objectId: variant.id,
          summary:
            `Added variant ${product.name} (${variant.variantLabel})` +
            (data.initialStock > 0 ? ` with ${data.initialStock} units` : '')
        },
        tx
      );

      return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: PRODUCT_INCLUDE });
    });

    return NextResponse.json({ product: serializeProduct(updated, costVisibility(admin)) }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('That variant already exists for this product.'));
    }
    return handleRouteError(err);
  }
}
