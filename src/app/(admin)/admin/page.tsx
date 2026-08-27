'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type DashboardSummary } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

function StatCard({
  label,
  value,
  hint,
  href,
  tone = 'default'
}: {
  label: string;
  value: string;
  hint?: string;
  href?: string;
  tone?: 'default' | 'warn';
}) {
  const body = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p
        className={`mt-1 text-xl font-bold tabular-nums lg:text-2xl ${
          tone === 'warn' && value !== '0' ? 'text-amber-text' : 'text-ink'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </>
  );

  return href ? (
    <Link href={href} className="card transition hover:border-accent">
      {body}
    </Link>
  ) : (
    <div className="card">{body}</div>
  );
}

export default function AdminDashboardPage() {
  // Auth is enforced by the admin layout that wraps this page.
  const { data, isPending, error } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<{ summary: DashboardSummary }>('/api/dashboard/summary'),
    // The owner leaves this screen open; stale figures are worse than a refetch.
    refetchInterval: 60_000
  });

  const s = data?.summary;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">
          Today, plus the last {s?.windowDays ?? 30} days.
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error.message}
        </p>
      )}
      {isPending && <p className="text-sm text-muted">Loading…</p>}

      {s && (
        <>
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Today's revenue"
              value={formatMoney(s.today.revenue)}
              hint="Since midnight"
              href="/admin/sales"
            />
            <StatCard
              label="Today's sales"
              value={String(s.today.sales)}
              hint="Transactions"
              href="/admin/sales"
            />
            <StatCard
              label="Needs restocking"
              value={String(s.inventory.needsRestock)}
              hint={`${s.inventory.lowStock} low, ${s.inventory.outOfStock} out`}
              href="/admin/inventory?lowStock=true"
              tone="warn"
            />
            <StatCard
              label={`Revenue, ${s.windowDays}d`}
              value={formatMoney(s.window.revenue)}
              hint={`${s.window.sales} sales`}
              href="/admin/invoices"
            />
          </section>

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Customers" value={String(s.counts.customers)} href="/admin/customers" />
            <StatCard
              label="Active employees"
              value={String(s.counts.activeEmployees)}
              href="/admin/employees"
            />
            <StatCard
              label="Variants tracked"
              value={String(s.inventory.variants)}
              href="/admin/inventory"
            />
            <StatCard
              label="Recorded actions"
              value={String(s.counts.activityEntries)}
              hint="Who did what"
              href="/admin/activity"
            />
          </section>

          <section className="card">
            <h2 className="font-semibold text-ink">Top products</h2>
            <p className="mt-1 text-sm text-muted">By units sold, last {s.windowDays} days.</p>

            {s.topProducts.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No sales in this period yet.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {s.topProducts.map((product, index) => (
                  <li key={product.productId} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="w-5 shrink-0 text-sm font-bold tabular-nums text-faint">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{product.name}</p>
                        <p className="truncate text-xs text-muted">{product.sku}</p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums text-ink">
                        {product.unitsSold} units
                      </p>
                      <p className="text-xs tabular-nums text-muted">
                        {formatMoney(product.revenue)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h2 className="font-semibold text-ink">Sales by employee</h2>
            <p className="mt-1 text-sm text-muted">Last {s.windowDays} days.</p>

            {s.salesByEmployee.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No sales in this period yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-muted">
                      <th className="pb-2 font-medium">Employee</th>
                      <th className="pb-2 text-right font-medium">Sales</th>
                      <th className="pb-2 text-right font-medium">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.salesByEmployee.map((row) => (
                      <tr key={row.employeeId} className="border-b border-line last:border-0">
                        <td className="py-2">
                          <span className="font-medium text-ink">{row.name}</span>
                          {row.inactive && (
                            <span className="ml-2 rounded-full bg-panel-2 px-2 py-0.5 text-xs font-semibold text-muted">
                              Inactive
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-right tabular-nums text-muted">{row.sales}</td>
                        <td className="py-2 text-right font-semibold tabular-nums text-ink">
                          {formatMoney(row.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
