'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Sale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { SaleList } from '@/components/sale-list';

export default function MySalesPage() {
  // The API scopes this to the signed-in employee; no client filter needed.
  const { data, isPending, error } = useQuery({
    queryKey: ['sales', 'mine'],
    queryFn: () => apiFetch<{ sales: Sale[]; summary: { count: number; total: string } }>('/api/sales')
  });

  const sales = data?.sales ?? [];

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold tracking-tight text-ink">My sales</h1>

      {data && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card">
            <p className="text-xs font-medium text-muted">Sales</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{data.summary.count}</p>
          </div>
          <div className="card">
            <p className="text-xs font-medium text-muted">Revenue</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {formatMoney(data.summary.total)}
            </p>
          </div>
        </div>
      )}

      {isPending && <p className="text-sm text-muted">Loading…</p>}
      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}
      {!isPending && sales.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">No sales yet. Start one from the New Sale button.</p>
        </div>
      )}

      <SaleList sales={sales} hrefBase="/sales" />
    </main>
  );
}
