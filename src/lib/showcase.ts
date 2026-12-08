import { Prisma } from '@prisma/client';

/** Products per showcase page. The client asks for the next page as the grid scrolls. */
export const SHOWCASE_PAGE_SIZE = 24;

export type ShowcaseQuery = {
  q: string;
  category: string | null;
  inStockOnly: boolean;
  page: number;
};

/** Never throws: a malformed page number falls back to the first page. */
export function parseShowcaseQuery(params: URLSearchParams): ShowcaseQuery {
  const rawPage = Number.parseInt(params.get('page') ?? '0', 10);
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    category: params.get('category')?.trim() || null,
    inStockOnly: params.get('inStock') === 'true',
    // Capped so a crafted ?page cannot turn into an enormous OFFSET.
    page: Number.isFinite(rawPage) && rawPage > 0 ? Math.min(rawPage, 10_000) : 0
  };
}

/**
 * The showcase sells, so it only ever lists ACTIVE products. Archived ones are
 * still reachable through barcode lookup, which explains why they cannot be sold.
 */
export function showcaseWhere(query: ShowcaseQuery): Prisma.ProductWhereInput {
  return {
    status: 'ACTIVE',
    ...(query.category ? { category: query.category } : {}),
    ...(query.inStockOnly ? { variants: { some: { currentStock: { gt: 0 } } } } : {}),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { sku: { contains: query.q, mode: 'insensitive' } },
            { category: { contains: query.q, mode: 'insensitive' } },
            { barcode: { contains: query.q, mode: 'insensitive' } }
          ]
        }
      : {})
  };
}
