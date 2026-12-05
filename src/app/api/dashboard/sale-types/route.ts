import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAdmin, handleRouteError } from '@/lib/authz';

export const dynamic = 'force-dynamic';

/** Calendar days covered, today included. */
const PERIOD_DAYS = { today: 1, '7d': 7, '30d': 30 } as const;
type Period = keyof typeof PERIOD_DAYS;

const SALE_TYPES = ['WHOLESALE', 'UNIT'] as const;
type SaleType = (typeof SALE_TYPES)[number];

const TOP_PRODUCTS = 10;

/**
 * Wholesale and unit sales side by side for one period. Day boundaries are
 * midnight in Africa/Casablanca, computed by Postgres so the server's own
 * timezone (UTC on Vercel) does not move them. Everything is summed in SQL.
 */
export async function GET(request: Request) {
  try {
    await requireAdmin();

    const param = new URL(request.url).searchParams.get('period') ?? 'today';
    if (!Object.hasOwn(PERIOD_DAYS, param)) {
      return NextResponse.json(
        { error: 'period must be one of: today, 7d, 30d' },
        { status: 400 }
      );
    }
    const period = param as Period;
    // Days to step back from today's Casablanca midnight.
    const back = PERIOD_DAYS[period] - 1;

    // createdAt is a timestamp without time zone holding UTC (Prisma's
    // default), so the boundary is converted back to a naive UTC timestamp
    // instead of leaning on the connection's TimeZone setting.
    const since = Prisma.sql`(
      ((date_trunc('day', now() AT TIME ZONE 'Africa/Casablanca') - make_interval(days => ${back}::int))
        AT TIME ZONE 'Africa/Casablanca') AT TIME ZONE 'UTC'
    )`;

    const [bounds, totals, products, combined] = await Promise.all([
      prisma.$queryRaw<Array<{ since: Date }>>`SELECT ${since} AS since`,
      // Units come from the items, revenue from the sale total (after any
      // discount), so the two are summed in separate subqueries to avoid
      // counting a sale total once per line.
      prisma.$queryRaw<
        Array<{ saleType: SaleType; revenue: string; sales: number; units: number }>
      >`
        SELECT s."saleType"::text AS "saleType",
               to_char(COALESCE(SUM(s.total), 0), 'FM999999999990.00') AS revenue,
               COUNT(*)::int AS sales,
               COALESCE(SUM(u.units), 0)::int AS units
        FROM "Sale" s
        LEFT JOIN (
          SELECT "saleId", SUM(quantity) AS units FROM "SaleItem" GROUP BY "saleId"
        ) u ON u."saleId" = s.id
        WHERE s."createdAt" >= ${since}
        GROUP BY s."saleType"
      `,
      prisma.$queryRaw<
        Array<{
          saleType: SaleType;
          productId: string;
          name: string;
          sku: string;
          units: number;
          revenue: string;
        }>
      >`
        SELECT "saleType", "productId", name, sku, units,
               to_char(revenue, 'FM999999999990.00') AS revenue
        FROM (
          SELECT s."saleType"::text AS "saleType",
                 p.id AS "productId", p.name, p.sku,
                 SUM(i.quantity)::int AS units,
                 SUM(i."lineTotal") AS revenue,
                 ROW_NUMBER() OVER (
                   PARTITION BY s."saleType"
                   ORDER BY SUM(i."lineTotal") DESC, SUM(i.quantity) DESC, p.name
                 ) AS rank
          FROM "SaleItem" i
          JOIN "Sale" s ON s.id = i."saleId"
          JOIN "Product" p ON p.id = i."productId"
          WHERE s."createdAt" >= ${since}
          GROUP BY s."saleType", p.id, p.name, p.sku
        ) ranked
        WHERE rank <= ${TOP_PRODUCTS}
        ORDER BY "saleType", rank
      `,
      prisma.$queryRaw<
        Array<{ revenue: string; sales: number; units: number }>
      >`
        SELECT to_char(COALESCE(SUM(s.total), 0), 'FM999999999990.00') AS revenue,
               COUNT(*)::int AS sales,
               COALESCE((
                 SELECT SUM(i.quantity) FROM "SaleItem" i
                 JOIN "Sale" s2 ON s2.id = i."saleId"
                 WHERE s2."createdAt" >= ${since}
               ), 0)::int AS units
        FROM "Sale" s
        WHERE s."createdAt" >= ${since}
      `
    ]);

    const byType = Object.fromEntries(
      SALE_TYPES.map((type) => {
        const row = totals.find((t) => t.saleType === type);
        return [
          type,
          {
            revenue: row?.revenue ?? '0.00',
            sales: row?.sales ?? 0,
            unitsSold: row?.units ?? 0,
            products: products
              .filter((p) => p.saleType === type)
              .map((p) => ({
                productId: p.productId,
                name: p.name,
                sku: p.sku,
                unitsSold: p.units,
                revenue: p.revenue
              }))
          }
        ];
      })
    ) as Record<SaleType, SaleTypeBlock>;


    return NextResponse.json({
      saleTypes: {
        period,
        timezone: 'Africa/Casablanca',
        since: bounds[0].since.toISOString(),
        total: {
          revenue: combined[0].revenue,
          sales: combined[0].sales,
          unitsSold: combined[0].units
        },
        wholesale: byType.WHOLESALE,
        unit: byType.UNIT
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}

type SaleTypeBlock = {
  revenue: string;
  sales: number;
  unitsSold: number;
  products: Array<{
    productId: string;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: string;
  }>;
};
