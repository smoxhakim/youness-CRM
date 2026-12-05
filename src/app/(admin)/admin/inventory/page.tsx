'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type InventoryRow } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { StockBadge } from '@/components/stock-badge';
import { ScanRestockButton } from '@/components/scan-restock';

type Counts = { total: number; lowStock: number; outOfStock: number };

export default function InventoryPage() {
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [q, setQ] = useState('');

  const { data, isPending, error } = useQuery({
    queryKey: ['inventory', lowStockOnly],
    queryFn: () =>
      apiFetch<{ inventory: InventoryRow[]; counts: Counts }>(
        `/api/inventory${lowStockOnly ? '?lowStock=true' : ''}`
      )
  });

  const rows = (data?.inventory ?? []).filter((row) => {
    if (!q.trim()) return true;
    const needle = q.trim().toLowerCase();
    return (
      row.productName.toLowerCase().includes(needle) ||
      row.sku.toLowerCase().includes(needle) ||
      row.variantLabel.toLowerCase().includes(needle)
    );
  });

  const counts = data?.counts;

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Inventory</h1>
          <p className="mt-1 text-sm text-muted">
            {isPending ? 'Loading…' : `${counts?.total ?? 0} variants tracked`}
          </p>
        </div>
        <ScanRestockButton />
      </div>

      {counts && (
        <div className="grid grid-cols-3 gap-3">
          <div className="card">
            <p className="text-xs font-medium text-muted">Variants</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-ink">{counts.total}</p>
          </div>
          <div className="card">
            <p className="text-xs font-medium text-muted">Low stock</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-amber-text">{counts.lowStock}</p>
          </div>
          <div className="card">
            <p className="text-xs font-medium text-muted">Out of stock</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-danger-text">{counts.outOfStock}</p>
          </div>
        </div>
      )}

      <input type="search" className="field-search" placeholder="Search product, SKU or variant" value={q} onChange={(e) => setQ(e.target.value)} />

      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={lowStockOnly} onChange={(e) => setLowStockOnly(e.target.checked)} className="h-4 w-4" />
        Needs restocking only
      </label>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}

      {!isPending && rows.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">
            {lowStockOnly ? 'Nothing needs restocking.' : 'No stock tracked yet. Add a product with variants.'}
          </p>
        </div>
      )}

      <ul className="list-grid">
        {rows.map((row) => (
          <li key={row.variantId}>
            <Link href={`/admin/products/${row.productId}`} className="card flex items-center justify-between gap-3 transition hover:border-accent">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{row.productName}</p>
                <p className="truncate text-sm text-muted">{row.variantLabel} · {row.sku}</p>
                <p className="mt-1 text-sm text-muted">
                  <span className="font-semibold tabular-nums">{row.currentStock}</span> units
                  <span className="text-faint"> · threshold {row.minStockLevel}</span>
                </p>
                <p className="text-sm text-faint">
                  {formatMoney(row.unitPrice)} unit · {formatMoney(row.wholesalePrice)} wholesale ·{' '}
                  {row.costPrice ? formatMoney(row.costPrice) : '—'} cost
                </p>
              </div>
              <StockBadge status={row.status} />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
