import type { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError } from './authz';
import { toMoneyString } from './money';
import { stockStatus, type StockStatus } from './stock';
import type { CostVisibility } from './products';

export const VARIANT_WITH_PRODUCT = {
  product: true
} satisfies Prisma.ProductVariantInclude;

type VariantWithProduct = Prisma.ProductVariantGetPayload<{
  include: typeof VARIANT_WITH_PRODUCT;
}>;

export type SerializedInventoryRow = {
  variantId: string;
  variantLabel: string;
  currentStock: number;
  status: StockStatus;
  productId: string;
  productName: string;
  sku: string;
  category: string;
  imageUrl: string | null;
  unitPrice: string;
  wholesalePrice: string;
  /** Present only for admins. */
  costPrice?: string | null;
  barcode: string | null;
  minStockLevel: number;
  productStatus: 'ACTIVE' | 'ARCHIVED';
};

export function serializeInventoryRow(
  variant: VariantWithProduct,
  { includeCost }: CostVisibility
): SerializedInventoryRow {
  return {
    variantId: variant.id,
    variantLabel: variant.variantLabel,
    currentStock: variant.currentStock,
    status: stockStatus(variant.currentStock, variant.product.minStockLevel),
    productId: variant.product.id,
    productName: variant.product.name,
    sku: variant.product.sku,
    category: variant.product.category,
    imageUrl: variant.product.imageUrl,
    unitPrice: toMoneyString(variant.product.unitPrice),
    wholesalePrice: toMoneyString(variant.product.wholesalePrice),
    ...(includeCost
      ? {
          costPrice:
            variant.product.costPrice === null ? null : toMoneyString(variant.product.costPrice)
        }
      : {}),
    barcode: variant.product.barcode,
    minStockLevel: variant.product.minStockLevel,
    productStatus: variant.product.status
  };
}

export async function loadVariantWithProduct(variantId: string): Promise<VariantWithProduct> {
  const variant = await prisma.productVariant.findUnique({
    where: { id: variantId },
    include: VARIANT_WITH_PRODUCT
  });
  if (!variant) throw ApiError.notFound('Variant not found.');
  return variant;
}

/**
 * Applies a signed stock change atomically and refuses to go negative.
 *
 * The guard is part of the UPDATE's WHERE clause rather than a read-then-write,
 * so two concurrent decrements cannot both pass a check and oversell. Postgres
 * evaluates `currentStock >= n` and the increment in one statement; a row count
 * of zero means the condition failed, which is the caller's signal to 409.
 *
 * The sale engine (Milestone 5) needs exactly this behaviour, so it lives here
 * rather than being reinvented per route.
 */
export async function applyStockChange(
  tx: Prisma.TransactionClient,
  variantId: string,
  quantityChange: number
): Promise<number> {
  const result = await tx.productVariant.updateMany({
    where: {
      id: variantId,
      // Only constrain removals: an addition can never drive stock below zero.
      ...(quantityChange < 0 ? { currentStock: { gte: Math.abs(quantityChange) } } : {})
    },
    data: { currentStock: { increment: quantityChange } }
  });

  if (result.count === 0) {
    const current = await tx.productVariant.findUnique({
      where: { id: variantId },
      select: { currentStock: true }
    });
    throw ApiError.conflict(
      `Not enough stock. ${current?.currentStock ?? 0} units available, tried to remove ${Math.abs(quantityChange)}.`
    );
  }

  const updated = await tx.productVariant.findUniqueOrThrow({
    where: { id: variantId },
    select: { currentStock: true }
  });

  return updated.currentStock;
}
