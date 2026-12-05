'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Product } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { ScanRestockButton } from '@/components/scan-restock';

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
          <h1 className="text-xl font-bold tracking-tight text-ink">Products</h1>
          <p className="mt-1 text-sm text-muted">
            {isPending ? 'Loading…' : `${products.length} ${products.length === 1 ? 'product' : 'products'}`}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <ScanRestockButton />
          <Link href="/admin/products/new" className="btn-primary">
            Add
          </Link>
        </div>
      </div>

      <input
        type="search"
        className="field-search"
        placeholder="Search name, SKU or category"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <label className="flex items-center gap-2 text-sm text-muted">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
          className="h-4 w-4"
        />
        Include archived
      </label>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error.message}
        </p>
      )}

      {!isPending && products.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">
            {q ? 'No products match that search.' : 'No products yet. Add your first one.'}
          </p>
        </div>
      )}

      <ul className="list-grid">
        {products.map((product) => (
          <li key={product.id}>
            <Link
              href={`/admin/products/${product.id}`}
              className="card flex items-start gap-3 transition hover:border-accent"
            >
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={product.imageUrl}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded object-cover"
                />
              ) : (
                <div className="h-14 w-14 shrink-0 rounded bg-panel-2" />
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-ink">{product.name}</p>
                  {product.status === 'ARCHIVED' && (
                    <span className="shrink-0 rounded-full bg-panel-2 px-2 py-0.5 text-xs font-semibold text-muted">
                      Archived
                    </span>
                  )}
                </div>
                <p className="truncate text-sm text-muted">
                  {product.sku} · {product.category}
                </p>
                <p className="mt-1 text-sm text-muted">
                  {formatMoney(product.unitPrice)}{' '}
                  <span className="text-faint">unit</span> ·{' '}
                  {formatMoney(product.wholesalePrice)}{' '}
                  <span className="text-faint">wholesale</span> ·{' '}
                  {product.costPrice ? formatMoney(product.costPrice) : '—'}{' '}
                  <span className="text-faint">cost</span>
                </p>
                <p className="mt-1 text-sm text-muted">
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
