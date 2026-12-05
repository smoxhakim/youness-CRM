import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError, isAdmin, type Session } from './authz';
import { toMoneyString } from './money';
import { stockStatus, type StockStatus } from './stock';

export const PRODUCT_INCLUDE = {
  variants: { orderBy: { variantLabel: 'asc' } }
} satisfies Prisma.ProductInclude;

type ProductWithVariants = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;

export type SerializedVariant = {
  id: string;
  variantLabel: string;
  currentStock: number;
  status: StockStatus;
};

export type SerializedProduct = {
  id: string;
  name: string;
  sku: string;
  category: string;
  description: string | null;
  imageUrl: string | null;
  unitPrice: string;
  wholesalePrice: string;
  /** Present only for admins. null on products created before cost tracking. */
  costPrice?: string | null;
  barcode: string | null;
  minStockLevel: number;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  variants: SerializedVariant[];
  totalStock: number;
};

/**
 * Cost figures are admin-only. Every serializer that could carry one takes this
 * flag explicitly, computed from the server session, so a new caller cannot
 * leak cost by forgetting to strip it.
 */
export type CostVisibility = { includeCost: boolean };

export function costVisibility(session: Session): CostVisibility {
  return { includeCost: isAdmin(session) };
}

/** Decimals become fixed 2dp strings here; they never reach the client as floats. */
export function serializeProduct(
  product: ProductWithVariants,
  { includeCost }: CostVisibility
): SerializedProduct {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    category: product.category,
    description: product.description,
    imageUrl: product.imageUrl,
    unitPrice: toMoneyString(product.unitPrice),
    wholesalePrice: toMoneyString(product.wholesalePrice),
    ...(includeCost
      ? { costPrice: product.costPrice === null ? null : toMoneyString(product.costPrice) }
      : {}),
    barcode: product.barcode,
    minStockLevel: product.minStockLevel,
    status: product.status,
    createdAt: product.createdAt.toISOString(),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      variantLabel: variant.variantLabel,
      currentStock: variant.currentStock,
      status: stockStatus(variant.currentStock, product.minStockLevel)
    })),
    totalStock: product.variants.reduce((sum, v) => sum + v.currentStock, 0)
  };
}

export async function loadProduct(id: string): Promise<ProductWithVariants> {
  const product = await prisma.product.findUnique({ where: { id }, include: PRODUCT_INCLUDE });
  if (!product) throw ApiError.notFound('Product not found.');
  return product;
}

/**
 * 409 that names the product already holding a barcode. Checked before the
 * write for a readable message; the unique index still backs it up under a race
 * (see barcodeConflictFromPrismaError).
 */
export async function assertBarcodeFree(
  db: Prisma.TransactionClient | typeof prisma,
  barcode: string | null | undefined,
  exceptProductId?: string
): Promise<void> {
  if (!barcode) return;
  const holder = await db.product.findUnique({
    where: { barcode },
    select: { id: true, name: true, sku: true }
  });
  if (holder && holder.id !== exceptProductId) {
    throw ApiError.conflict(
      `Barcode ${barcode} is already used by ${holder.name} (${holder.sku}).`
    );
  }
}

/** Maps a unique-constraint failure to the right 409, or null if it is not one. */
export async function uniqueConflictFromPrismaError(
  err: unknown,
  barcode: string | null | undefined
): Promise<ApiError | null> {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== 'P2002') return null;
  const target = err.meta?.target;
  const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
  if (fields.some((f) => f.includes('barcode')) && barcode) {
    try {
      await assertBarcodeFree(prisma, barcode);
    } catch (conflict) {
      if (conflict instanceof ApiError) return conflict;
    }
    return ApiError.conflict(`Barcode ${barcode} is already used by another product.`);
  }
  return ApiError.conflict('A product with that SKU already exists.');
}

type PricedProduct = {
  unitPrice: Prisma.Decimal;
  wholesalePrice: Prisma.Decimal;
  costPrice: Prisma.Decimal | null;
  barcode: string | null;
};

/**
 * Human-readable price and barcode diff for the activity log, e.g.
 * "cost none -> 12.00, barcode none -> ABC-123". Empty when nothing changed.
 * The activity log is admin-only, so cost may appear here.
 */
export function describePriceChanges(before: PricedProduct, after: PricedProduct): string {
  const money = (v: Prisma.Decimal | null) => (v === null ? 'none' : toMoneyString(v));
  const changes: string[] = [];
  const pairs: Array<[string, Prisma.Decimal | null, Prisma.Decimal | null]> = [
    ['unit', before.unitPrice, after.unitPrice],
    ['wholesale', before.wholesalePrice, after.wholesalePrice],
    ['cost', before.costPrice, after.costPrice]
  ];
  for (const [label, a, b] of pairs) {
    if (money(a) !== money(b)) changes.push(`${label} ${money(a)} -> ${money(b)}`);
  }
  if (before.barcode !== after.barcode) {
    changes.push(`barcode ${before.barcode ?? 'none'} -> ${after.barcode ?? 'none'}`);
  }
  return changes.join(', ');
}
