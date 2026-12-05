import { NextRequest, NextResponse } from 'next/server';
import { costVisibility } from '@/lib/products';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { VARIANT_WITH_PRODUCT, applyStockChange, loadVariantWithProduct, serializeInventoryRow } from '@/lib/inventory';
import { adjustStockSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

type Params = { params: { variantId: string } };

/**
 * Corrections: damage, shrinkage, recounts, customer returns. Signed, and a
 * reason is mandatory — an unexplained stock correction tells the owner nothing
 * when they audit the ledger months later.
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const variant = await loadVariantWithProduct(params.variantId);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = adjustStockSchema.parse(body);

    const row = await prisma.$transaction(async (tx) => {
      // Throws 409 if the removal would drive stock below zero.
      const newStock = await applyStockChange(tx, variant.id, data.quantityChange);

      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          // A positive correction is a return of goods to stock; anything else
          // is an adjustment. Both are distinct from ADD, which is new supply.
          type: data.quantityChange > 0 ? 'RETURN' : 'ADJUSTMENT',
          quantityChange: data.quantityChange,
          reason: data.reason,
          performedByUserId: admin.userId
        }
      });

      const sign = data.quantityChange > 0 ? '+' : '';

      await logActivity(
        {
          userId: admin.userId,
          action: 'STOCK_ADJUSTED',
          module: 'inventory',
          objectType: 'ProductVariant',
          objectId: variant.id,
          summary: `${variant.product.name} (${variant.variantLabel}) ${sign}${data.quantityChange} units — now ${newStock}. Reason: ${data.reason}`
        },
        tx
      );

      return tx.productVariant.findUniqueOrThrow({
        where: { id: variant.id },
        include: VARIANT_WITH_PRODUCT
      });
    });

    return NextResponse.json({ variant: serializeInventoryRow(row, costVisibility(admin)) });
  } catch (err) {
    return handleRouteError(err);
  }
}
