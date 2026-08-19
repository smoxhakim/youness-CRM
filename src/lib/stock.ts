/**
 * Stock status is derived, never stored (ARCHITECTURE.md, ProductVariant).
 * Computing it in one place keeps the list view, the detail view and the
 * low-stock dashboard count from drifting apart.
 */
export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export function stockStatus(currentStock: number, minStockLevel: number): StockStatus {
  // Order matters: with minStockLevel 0, a stock of 0 satisfies `<=` too, and
  // "out of stock" is the more useful thing to tell someone than "low".
  if (currentStock <= 0) return 'OUT_OF_STOCK';
  if (currentStock <= minStockLevel) return 'LOW_STOCK';
  return 'IN_STOCK';
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  IN_STOCK: 'In stock',
  LOW_STOCK: 'Low stock',
  OUT_OF_STOCK: 'Out of stock'
};
