import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { PRODUCT_INCLUDE, loadProduct, serializeProduct, costVisibility } from '@/lib/products';
import { updateVariantSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string; variantId: string } };

async function loadVariant(productId: string, variantId: string) {
  const variant = await prisma.productVariant.findFirst({
    where: { id: variantId, productId }
  });
  if (!variant) throw ApiError.notFound('Variant not found for this product.');
  return variant;
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const product = await loadProduct(params.id);
    const variant = await loadVariant(product.id, params.variantId);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = updateVariantSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const renamed = await tx.productVariant.update({
        where: { id: variant.id },
        data: { variantLabel: data.variantLabel }
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'VARIANT_UPDATED',
          module: 'inventory',
          objectType: 'ProductVariant',
          objectId: renamed.id,
          summary: `Renamed variant ${variant.variantLabel} to ${renamed.variantLabel} on ${product.name}`
        },
        tx
      );

      return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: PRODUCT_INCLUDE });
    });

    return NextResponse.json({ product: serializeProduct(updated, costVisibility(admin)) });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return handleRouteError(ApiError.conflict('That variant already exists for this product.'));
    }
    return handleRouteError(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const product = await loadProduct(params.id);
    const variant = await loadVariant(product.id, params.variantId);

    // Per ARCHITECTURE.md: refuse while units remain. Deleting stock that is
    // physically on a shelf would make the ledger lie.
    if (variant.currentStock !== 0) {
      throw ApiError.conflict(
        `This variant still holds ${variant.currentStock} units. Adjust the stock to zero first.`
      );
    }

    // Sale history points at variants, so a variant that has ever sold cannot be
    // removed without orphaning past invoice lines.
    const soldCount = await prisma.saleItem.count({ where: { variantId: variant.id } });
    if (soldCount > 0) {
      throw ApiError.conflict(
        'This variant appears on past sales and cannot be deleted. Archive the product instead.'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.stockMovement.deleteMany({ where: { variantId: variant.id } });
      await tx.productVariant.delete({ where: { id: variant.id } });

      await logActivity(
        {
          userId: admin.userId,
          action: 'VARIANT_DELETED',
          module: 'inventory',
          objectType: 'ProductVariant',
          objectId: variant.id,
          summary: `Deleted variant ${variant.variantLabel} from ${product.name}`
        },
        tx
      );

      return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: PRODUCT_INCLUDE });
    });

    return NextResponse.json({ product: serializeProduct(updated, costVisibility(admin)) });
  } catch (err) {
    return handleRouteError(err);
  }
}
