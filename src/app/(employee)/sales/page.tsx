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
      <h1 className="text-xl font-bold tracking-tight text-slate-900">My sales</h1>

      {data && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card">
            <p className="text-xs font-medium text-slate-500">Sales</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{data.summary.count}</p>
          </div>
          <div className="card">
            <p className="text-xs font-medium text-slate-500">Revenue</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
              {formatMoney(data.summary.total)}
            </p>
          </div>
        </div>
      )}

      {isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error.message}</p>
      )}
      {!isPending && sales.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-slate-500">No sales yet. Start one from the New Sale button.</p>
        </div>
      )}

      <SaleList sales={sales} hrefBase="/sales" />
    </main>
  );
}
