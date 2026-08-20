import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { stockStatus } from '@/lib/stock';
import { formatMoney } from '@/lib/money';

export const metadata = { title: 'Dashboard — Wholesale CRM' };

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  // Auth is enforced by the admin layout that wraps this page.
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [activeEmployees, inactiveEmployees, productCount, customerCount, variants, today] =
    await Promise.all([
    prisma.user.count({ where: { role: 'EMPLOYEE', status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'EMPLOYEE', status: 'INACTIVE' } }),
    prisma.product.count({ where: { status: 'ACTIVE' } }),
    prisma.customer.count(),
    prisma.productVariant.findMany({
      where: { product: { status: 'ACTIVE' } },
      select: { currentStock: true, product: { select: { minStockLevel: true } } }
    }),
    prisma.sale.aggregate({
      where: { createdAt: { gte: startOfDay } },
      _sum: { total: true },
      _count: true
    })
  ]);

  // Low stock compares two columns, which Prisma cannot express in a where
  // clause, so the tally happens here. Same rule as /api/inventory.
  const needsRestock = variants.filter(
    (v) => stockStatus(v.currentStock, v.product.minStockLevel) !== 'IN_STOCK'
  ).length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-500">Business overview, last 30 days.</p>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Link href="/admin/sales" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Today&apos;s revenue</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {formatMoney(today._sum.total ? today._sum.total.toFixed(2) : '0.00')}
          </p>
          <p className="mt-1 text-xs text-slate-400">Since midnight</p>
        </Link>

        <Link href="/admin/sales" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Today&apos;s sales</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{today._count}</p>
          <p className="mt-1 text-xs text-slate-400">Transactions</p>
        </Link>
        <Link href="/admin/inventory?lowStock=true" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Needs restocking</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              needsRestock > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {needsRestock}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            of {variants.length} {variants.length === 1 ? 'variant' : 'variants'}
          </p>
        </Link>

        <Link href="/admin/products" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Products</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{productCount}</p>
          <p className="mt-1 text-xs text-slate-400">Active catalogue</p>
        </Link>

        <Link href="/admin/customers" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Customers</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{customerCount}</p>
          <p className="mt-1 text-xs text-slate-400">Unit &amp; wholesale</p>
        </Link>

        <Link href="/admin/employees" className="card transition hover:border-brand-300">
          <p className="text-sm font-medium text-slate-500">Active employees</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{activeEmployees}</p>
          <p className="mt-1 text-xs text-slate-400">
            {inactiveEmployees > 0 ? `${inactiveEmployees} deactivated` : 'Manage staff'}
          </p>
        </Link>
      </section>

      <section className="card">
        <h2 className="font-semibold text-slate-900">Setup progress</h2>
        <p className="mt-1 text-sm text-slate-500">
          Products, customers, and the sale flow land in the milestones ahead.
        </p>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Auth, roles &amp; protected routes
          </li>
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Employee management
          </li>
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Products &amp; inventory
          </li>
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Customers
          </li>
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Sales
          </li>
          <li className="flex items-center gap-2 text-slate-700">
            <span aria-hidden className="text-green-600">✓</span> Invoices
          </li>
        </ul>
      </section>
    </main>
  );
}
