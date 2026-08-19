import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { stockStatus } from '@/lib/stock';

export const metadata = { title: 'Dashboard — Wholesale CRM' };

export const dynamic = 'force-dynamic';

/** Placeholder metric card. Real numbers arrive with /api/dashboard/summary in Milestone 7. */
function MetricCard({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="card">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-300">—</p>
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </div>
  );
}

export default async function AdminDashboardPage() {
  // Auth is enforced by the admin layout that wraps this page.
  const [activeEmployees, inactiveEmployees, productCount, customerCount, variants] = await Promise.all([
    prisma.user.count({ where: { role: 'EMPLOYEE', status: 'ACTIVE' } }),
    prisma.user.count({ where: { role: 'EMPLOYEE', status: 'INACTIVE' } }),
    prisma.product.count({ where: { status: 'ACTIVE' } }),
    prisma.customer.count(),
    prisma.productVariant.findMany({
      where: { product: { status: 'ACTIVE' } },
      select: { currentStock: true, product: { select: { minStockLevel: true } } }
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
        <MetricCard label="Today's revenue" hint="Milestone 7" />
        <MetricCard label="Today's sales" hint="Milestone 7" />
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
          <li className="flex items-center gap-2 text-slate-400">
            <span aria-hidden>○</span> Sales &amp; invoices
          </li>
        </ul>
      </section>
    </main>
  );
}
