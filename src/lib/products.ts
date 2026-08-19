import { Prisma } from '@prisma/client';
import { prisma } from './prisma';
import { ApiError } from './authz';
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
  minStockLevel: number;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  variants: SerializedVariant[];
  totalStock: number;
};

/** Decimals become fixed 2dp strings here; they never reach the client as floats. */
export function serializeProduct(product: ProductWithVariants): SerializedProduct {
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    category: product.category,
    description: product.description,
    imageUrl: product.imageUrl,
    unitPrice: toMoneyString(product.unitPrice),
    wholesalePrice: toMoneyString(product.wholesalePrice),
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
