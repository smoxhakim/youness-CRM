'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type StockMovement } from '@/lib/apiClient';

const TYPES = ['ALL', 'ADD', 'SALE', 'ADJUSTMENT', 'RETURN'] as const;

const TYPE_STYLE: Record<StockMovement['type'], string> = {
  ADD: 'bg-tint-ok text-accent-text',
  SALE: 'bg-tint-mut text-muted',
  ADJUSTMENT: 'bg-tint-low text-amber-text',
  RETURN: 'bg-tint-ok text-accent-text'
};

export default function StockMovementsPage() {
  const [type, setType] = useState<(typeof TYPES)[number]>('ALL');

  const { data, isPending, error } = useQuery({
    queryKey: ['stock-movements', type],
    queryFn: () =>
      apiFetch<{ movements: StockMovement[]; limit: number }>(
        `/api/stock-movements${type === 'ALL' ? '' : `?type=${type}`}`
      )
  });

  const movements = data?.movements ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Stock movements</h1>
        <p className="mt-1 text-sm text-muted">
          Every change to stock, and who made it. {isPending ? '' : `Showing the latest ${movements.length}.`}
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`touch-target whitespace-nowrap rounded px-3 text-sm font-medium transition ${
              type === t ? 'bg-accent text-white' : 'bg-panel-2 text-ink'
            }`}
          >
            {t === 'ALL' ? 'All' : t.charAt(0) + t.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}

      {!isPending && movements.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">No stock movements recorded yet.</p>
        </div>
      )}

      <ul className="list-grid">
        {movements.map((m) => (
          <li key={m.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{m.productName}</p>
                <p className="truncate text-sm text-muted">{m.variantLabel} · {m.sku}</p>
              </div>
              <div className="text-right">
                <p className={`text-lg font-bold tabular-nums ${m.quantityChange > 0 ? 'text-accent-text' : 'text-danger-text'}`}>
                  {m.quantityChange > 0 ? '+' : ''}{m.quantityChange}
                </p>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${TYPE_STYLE[m.type]}`}>
                  {m.type.charAt(0) + m.type.slice(1).toLowerCase()}
                </span>
              </div>
            </div>
            <p className="mt-2 text-sm text-muted">
              {m.performedBy} · {new Date(m.createdAt).toLocaleString()}
              {m.reason ? ` · ${m.reason}` : ''}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
