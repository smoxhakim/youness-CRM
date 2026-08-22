import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin, handleRouteError } from '@/lib/authz';
import { stockStatus } from '@/lib/stock';

export const dynamic = 'force-dynamic';

const WINDOW_DAYS = 30;

/**
 * Computed on request. At this data size the aggregate queries are cheap and a
 * separate analytics store would be a liability, not a feature
 * (ARCHITECTURE.md, "Dashboard aggregator").
 */
export async function GET() {
  try {
    await requireAdmin();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const since = new Date();
    since.setDate(since.getDate() - WINDOW_DAYS);
    since.setHours(0, 0, 0, 0);

    const [
      today,
      window,
      variants,
      topItems,
      byEmployee,
      customerCount,
      activeEmployees,
      activityCount
    ] = await Promise.all([
        prisma.sale.aggregate({
          where: { createdAt: { gte: startOfToday } },
          _sum: { total: true },
          _count: true
        }),
        prisma.sale.aggregate({
          where: { createdAt: { gte: since } },
          _sum: { total: true },
          _count: true
        }),
        prisma.productVariant.findMany({
          where: { product: { status: 'ACTIVE' } },
          select: { currentStock: true, product: { select: { minStockLevel: true } } }
        }),
        prisma.saleItem.groupBy({
          by: ['productId'],
          where: { sale: { createdAt: { gte: since } } },
          _sum: { quantity: true, lineTotal: true },
          orderBy: { _sum: { quantity: 'desc' } },
          take: 5
        }),
        prisma.sale.groupBy({
          by: ['employeeId'],
          where: { createdAt: { gte: since } },
          _sum: { total: true },
          _count: true,
          orderBy: { _sum: { total: 'desc' } }
        }),
        prisma.customer.count(),
        prisma.user.count({ where: { role: 'EMPLOYEE', status: 'ACTIVE' } }),
        prisma.activityLog.count()
      ]);

    // groupBy returns ids only, so resolve the names in one round trip each
    // rather than a query per row.
    const [products, employees] = await Promise.all([
      prisma.product.findMany({
        where: { id: { in: topItems.map((i) => i.productId) } },
        select: { id: true, name: true, sku: true }
      }),
      prisma.user.findMany({
        where: { id: { in: byEmployee.map((e) => e.employeeId) } },
        select: { id: true, name: true, status: true }
      })
    ]);
    const productById = new Map(products.map((p) => [p.id, p]));
    const employeeById = new Map(employees.map((e) => [e.id, e]));

    // Low stock compares two columns, which Prisma cannot express in a where
    // clause, so the tally happens here. Same rule as /api/inventory.
    let lowStock = 0;
    let outOfStock = 0;
    for (const variant of variants) {
      const status = stockStatus(variant.currentStock, variant.product.minStockLevel);
      if (status === 'LOW_STOCK') lowStock += 1;
      if (status === 'OUT_OF_STOCK') outOfStock += 1;
    }

    return NextResponse.json({
      summary: {
        windowDays: WINDOW_DAYS,
        today: {
          revenue: today._sum.total ? today._sum.total.toFixed(2) : '0.00',
          sales: today._count
        },
        window: {
          revenue: window._sum.total ? window._sum.total.toFixed(2) : '0.00',
          sales: window._count
        },
        inventory: {
          variants: variants.length,
          lowStock,
          outOfStock,
          needsRestock: lowStock + outOfStock
        },
        counts: { customers: customerCount, activeEmployees, activityEntries: activityCount },
        topProducts: topItems.map((item) => ({
          productId: item.productId,
          name: productById.get(item.productId)?.name ?? 'Unknown product',
          sku: productById.get(item.productId)?.sku ?? '',
          unitsSold: item._sum.quantity ?? 0,
          revenue: item._sum.lineTotal ? item._sum.lineTotal.toFixed(2) : '0.00'
        })),
        salesByEmployee: byEmployee.map((row) => ({
          employeeId: row.employeeId,
          name: employeeById.get(row.employeeId)?.name ?? 'Unknown',
          // Deactivated staff keep their history, so the table must still be
          // able to explain who they were.
          inactive: employeeById.get(row.employeeId)?.status === 'INACTIVE',
          sales: row._count,
          revenue: row._sum.total ? row._sum.total.toFixed(2) : '0.00'
        }))
      }
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
