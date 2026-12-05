import { NextRequest, NextResponse } from 'next/server';
import { costVisibility } from '@/lib/products';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity';
import { requireAdmin, handleRouteError, ApiError } from '@/lib/authz';
import { VARIANT_WITH_PRODUCT, applyStockChange, loadVariantWithProduct, serializeInventoryRow } from '@/lib/inventory';
import { addStockSchema } from '@/lib/schemas/product';

export const dynamic = 'force-dynamic';

type Params = { params: { variantId: string } };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const admin = await requireAdmin();
    const variant = await loadVariantWithProduct(params.variantId);

    const body = await req.json().catch(() => {
      throw ApiError.badRequest('Request body must be valid JSON.');
    });
    const data = addStockSchema.parse(body);
    const reason = data.reason?.trim() ? data.reason.trim() : 'New shipment';

    const row = await prisma.$transaction(async (tx) => {
      const newStock = await applyStockChange(tx, variant.id, data.quantity);

      await tx.stockMovement.create({
        data: {
          variantId: variant.id,
          type: 'ADD',
          quantityChange: data.quantity,
          reason,
          performedByUserId: admin.userId
        }
      });

      await logActivity(
        {
          userId: admin.userId,
          action: 'STOCK_ADDED',
          module: 'inventory',
          objectType: 'ProductVariant',
          objectId: variant.id,
          summary: `${variant.product.name} (${variant.variantLabel}) +${data.quantity} units — now ${newStock}. ${reason}`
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
