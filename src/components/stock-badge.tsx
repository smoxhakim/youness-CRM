import type { StockStatusValue } from '@/lib/apiClient';

const CLASS: Record<StockStatusValue, string> = {
  IN_STOCK: 'pill-ok',
  LOW_STOCK: 'pill-low',
  OUT_OF_STOCK: 'pill-out'
};

// The word carries the meaning, not the colour: roughly 8% of men cannot
// separate red from green.
const LABEL: Record<StockStatusValue, string> = {
  IN_STOCK: 'In stock',
  LOW_STOCK: 'Low stock',
  OUT_OF_STOCK: 'Out of stock'
};

export function StockBadge({ status }: { status: StockStatusValue }) {
  return <span className={CLASS[status]}>{LABEL[status]}</span>;
}
