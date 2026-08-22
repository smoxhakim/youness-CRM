'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Product } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { StockBadge } from '@/components/stock-badge';

export default function ProductsPage() {
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const { data, isPending, error } = useQuery({
    queryKey: ['products', q, showArchived],
    queryFn: () =>
      apiFetch<{ products: Product[] }>(
        `/api/products?${new URLSearchParams({
          ...(q ? { q } : {}),
          ...(showArchived ? { status: 'ALL' } : {})
        })}`
      )
  });

  const products = data?.products ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Products</h1>
          <p className="mt-1 text-sm text-slate-500">
            {isPending ? 'Loading…' : `${products.length} ${products.length === 1 ? 'product' : 'products'}`}
          </p>
        </div>
        <Link href="/admin/products/new" className="btn-primary">
          Add
        </Link>
      </div>

      <input
        type="search"
        className="field-search"
        placeholder="Search name, SKU or category"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
          className="h-4 w-4"
        />
        Include archived
      </label>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error.message}
        </p>
      )}

      {!isPending && products.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-slate-500">
            {q ? 'No products match that search.' : 'No products yet. Add your first one.'}
          </p>
        </div>
      )}

      <ul className="list-grid">
        {products.map((product) => (
          <li key={product.id}>
            <Link
              href={`/admin/products/${product.id}`}
              className="card flex items-start gap-3 transition hover:border-brand-300"
            >
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="h-14 w-14 shrink-0 rounded-lg bg-slate-100" />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-slate-900">{product.name}</p>
                  {product.status === 'ARCHIVED' && (
                    <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-600">
                      Archived
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-slate-500">
                  {product.sku} · {product.category}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {formatMoney(product.unitPrice)}{' '}
                  <span className="text-slate-400">unit</span> ·{' '}
                  {formatMoney(product.wholesalePrice)}{' '}
                  <span className="text-slate-400">wholesale</span>
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {product.totalStock} units across {product.variants.length}{' '}
                  {product.variants.length === 1 ? 'variant' : 'variants'}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
