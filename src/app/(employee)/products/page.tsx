'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Product } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { StockBadge } from '@/components/stock-badge';

/** Read-only for employees: they can check stock and price, not change them. */
export default function EmployeeProductsPage() {
  const [q, setQ] = useState('');

  const { data, isPending } = useQuery({
    queryKey: ['products', q],
    queryFn: () =>
      apiFetch<{ products: Product[] }>(`/api/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  });

  const products = data?.products ?? [];

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold tracking-tight text-slate-900">Products</h1>
      <input type="search" className="field" placeholder="Search product or SKU" value={q} onChange={(e) => setQ(e.target.value)} />

      {isPending && <p className="text-sm text-slate-500">Loading…</p>}

      <ul className="space-y-2">
        {products.map((product) => (
          <li key={product.id} className="card space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{product.name}</p>
                <p className="truncate text-sm text-slate-500">{product.sku}</p>
              </div>
              <div className="shrink-0 text-right text-sm">
                <p className="font-semibold text-slate-900">{formatMoney(product.unitPrice)}</p>
                <p className="text-slate-400">{formatMoney(product.wholesalePrice)} wholesale</p>
              </div>
            </div>
            <ul className="space-y-1">
              {product.variants.map((variant) => (
                <li key={variant.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate text-slate-700">{variant.variantLabel}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-slate-500">{variant.currentStock}</span>
                    <StockBadge status={variant.status} />
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </main>
  );
}
