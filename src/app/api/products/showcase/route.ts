import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requirePermission, handleRouteError } from '@/lib/authz';
import { PRODUCT_INCLUDE, serializeProduct, costVisibility } from '@/lib/products';
import { SHOWCASE_PAGE_SIZE, parseShowcaseQuery, showcaseWhere } from '@/lib/showcase';

export const dynamic = 'force-dynamic';

/**
 * GET /api/products/showcase?q=&category=&inStock=true&page=0
 * The home-screen product grid for admins and employees. Paged, ACTIVE only.
 * Cost goes through the same role-aware serializer as every other product
 * route, decided from the server session, so an employee never receives it.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await requirePermission('VIEW_PRODUCTS');
    const query = parseShowcaseQuery(req.nextUrl.searchParams);

    const [rows, categories] = await Promise.all([
      prisma.product.findMany({
        where: showcaseWhere(query),
        include: PRODUCT_INCLUDE,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: query.page * SHOWCASE_PAGE_SIZE,
        // One extra row says whether another page exists without a count query.
        take: SHOWCASE_PAGE_SIZE + 1
      }),
      prisma.product.findMany({
        where: { status: 'ACTIVE' },
        distinct: ['category'],
        select: { category: true },
        orderBy: { category: 'asc' }
      })
    ]);

    const visibility = costVisibility(session);
    return NextResponse.json({
      products: rows.slice(0, SHOWCASE_PAGE_SIZE).map((p) => serializeProduct(p, visibility)),
      nextPage: rows.length > SHOWCASE_PAGE_SIZE ? query.page + 1 : null,
      categories: categories.map((c) => c.category)
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
