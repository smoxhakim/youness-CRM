'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  apiFetch,
  type SalePeriod,
  type SaleTypeBlock,
  type SaleTypesSummary
} from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

const PERIODS: Array<{ value: SalePeriod; label: string; hint: string }> = [
  { value: 'today', label: 'Today', hint: 'Since midnight, Casablanca time' },
  { value: '7d', label: '7 days', hint: 'Today and the 6 days before' },
  { value: '30d', label: '30 days', hint: 'Today and the 29 days before' }
];

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="label">{label}</p>
      <p className="num-md mt-1 truncate text-ink">{value}</p>
    </div>
  );
}

function TypeBlock({ title, block }: { title: string; block: SaleTypeBlock }) {
  return (
    <section className="card" aria-label={`${title} sales`}>
      <h3 className="h-section">{title}</h3>

      {block.sales === 0 ? (
        <p className="mt-3 text-sm text-muted">No {title.toLowerCase()} sales in this period.</p>
      ) : (
        <>
          <div className="mt-3">
            <p className="label">Revenue</p>
            <p className="num-lg mt-1.5 text-ink">{formatMoney(block.revenue)}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
            <Figure label="Sales" value={String(block.sales)} />
            <Figure label="Units sold" value={String(block.unitsSold)} />
          </div>

          <p className="label mt-4">Products sold, by revenue</p>
          <ul className="mt-2 divide-y divide-line">
            {block.products.map((product, index) => (
              <li key={product.productId} className="flex items-center justify-between gap-3 py-2">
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
                    {formatMoney(product.revenue)}
                  </p>
                  <p className="text-xs tabular-nums text-muted">{product.unitsSold} {product.unitsSold === 1 ? 'unit' : 'units'}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Wholesale and unit sales side by side for a chosen period. */
export function SaleTypesPanel() {
  const [period, setPeriod] = useState<SalePeriod>('today');

  const { data, isPending, error } = useQuery({
    queryKey: ['dashboard', 'sale-types', period],
    queryFn: () =>
      apiFetch<{ saleTypes: SaleTypesSummary }>(`/api/dashboard/sale-types?period=${period}`),
    refetchInterval: 60_000,
    // Keep the previous period on screen while the next one loads.
    placeholderData: (previous) => previous
  });

  const s = data?.saleTypes;
  const active = PERIODS.find((p) => p.value === period)!;

  return (
    <section className="space-y-3" aria-labelledby="sale-types-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="sale-types-heading" className="h-section">Sales by type</h2>
          <p className="mt-1 text-sm text-muted">{active.hint}.</p>
        </div>
        <div
          role="group"
          aria-label="Period"
          className="flex w-full rounded border border-line bg-panel p-1 sm:w-auto"
        >
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={period === p.value}
              onClick={() => setPeriod(p.value)}
              className={`touch-target flex-1 rounded-sm px-4 font-cond text-sm font-bold uppercase tracking-[.06em] transition sm:flex-none ${
                period === p.value ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error.message}
        </p>
      )}
      {isPending && <p className="text-sm text-muted">Loading…</p>}

      {s && (
        <>
          <div className="tile-hero">
            <p className="label text-accent-ink opacity-70">Total revenue</p>
            <p className="num-hero mt-1.5">{formatMoney(s.total.revenue)}</p>
            <p className="mt-1.5 text-[10.5px] uppercase tracking-[.08em] text-accent-ink opacity-60">
              {s.total.sales} {s.total.sales === 1 ? 'sale' : 'sales'} · {s.total.unitsSold}{' '}
              {s.total.unitsSold === 1 ? 'unit' : 'units'}
            </p>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            <TypeBlock title="Wholesale" block={s.wholesale} />
            <TypeBlock title="Unit" block={s.unit} />
          </div>
        </>
      )}
    </section>
  );
}
