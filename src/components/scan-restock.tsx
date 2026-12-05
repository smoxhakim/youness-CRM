'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiClientError, type Product, type Variant } from '@/lib/apiClient';
import { StockBadge } from '@/components/stock-badge';
import { ScanButton } from '@/components/scan-button';

/**
 * Admin "Scan" entry point: scan a code, then restock the matching product or
 * create one. Stock goes through the same add-stock and add-variant endpoints
 * as the product page, so StockMovement and ActivityLog rows are unchanged.
 */
export function ScanRestockButton() {
  const [code, setCode] = useState<string | null>(null);

  return (
    <>
      <ScanButton label="Scan" title="Scan to restock" onCode={setCode} />
      {code && <ScanRestockPanel key={code} barcode={code} onClose={() => setCode(null)} onRescan={setCode} />}
    </>
  );
}

function ScanRestockPanel({
  barcode,
  onClose,
  onRescan
}: {
  barcode: string;
  onClose: () => void;
  onRescan: (code: string) => void;
}) {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);

  const lookup = useQuery({
    queryKey: ['product-lookup', barcode],
    queryFn: () => apiFetch<{ product: Product }>(`/api/products/lookup?${new URLSearchParams({ barcode })}`),
    retry: false
  });

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['product-lookup', barcode] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
    ]);
  }

  const notFound = lookup.error instanceof ApiClientError && lookup.error.status === 404;
  const product = lookup.data?.product;

  return (
    <div role="dialog" aria-modal="true" aria-label="Scanned product" className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-lg bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted">Scanned code</p>
            <p className="truncate font-mono text-sm font-semibold text-ink">{barcode}</p>
          </div>
          <button type="button" onClick={onClose} className="touch-target shrink-0 rounded bg-panel-2 px-4 text-sm font-semibold text-ink">
            Close
          </button>
        </div>

        {lookup.isPending && <p className="text-sm text-muted">Looking up…</p>}

        {notFound && (
          <div className="card space-y-3">
            <p className="font-semibold text-ink">No product has this barcode.</p>
            <p className="text-sm text-muted">Create one now; the barcode is filled in for you.</p>
            <Link href={`/admin/products/new?${new URLSearchParams({ barcode })}`} className="btn-primary w-full">
              Create product
            </Link>
          </div>
        )}

        {lookup.error && !notFound && (
          <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{lookup.error.message}</p>
        )}

        {notice && <p className="rounded bg-tint-ok px-4 py-3 text-sm font-medium text-accent-text">{notice}</p>}

        {product && (
          <section className="card space-y-3">
            <div className="flex items-start gap-3">
              {product.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={product.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />
              ) : (
                <div className="h-14 w-14 shrink-0 rounded bg-panel-2" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-ink">{product.name}</p>
                  {product.status === 'ARCHIVED' && (
                    <span className="shrink-0 rounded-full bg-panel-2 px-2 py-0.5 text-xs font-semibold text-muted">Archived</span>
                  )}
                </div>
                <p className="truncate text-sm text-muted">{product.sku} · {product.totalStock} units in stock</p>
              </div>
            </div>

            {product.status === 'ARCHIVED' ? (
              <p className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
                This product is archived, so its stock cannot be changed here. Restore it from the product page first.
              </p>
            ) : (
              <>
                {product.variants.length === 0 && (
                  <p className="text-sm text-muted">No variants yet. Add one below to start stocking it.</p>
                )}
                <ul className="space-y-2">
                  {product.variants.map((variant) => (
                    <VariantRestockRow
                      key={variant.id}
                      variant={variant}
                      onDone={async (qty) => {
                        setNotice(`Added ${qty} to ${variant.variantLabel}.`);
                        await refresh();
                      }}
                    />
                  ))}
                </ul>
                <AddVariantForm
                  productId={product.id}
                  onDone={async (label) => {
                    setNotice(`Variant ${label} added.`);
                    await refresh();
                  }}
                />
              </>
            )}

            <Link href={`/admin/products/${product.id}`} className="block text-sm font-medium text-accent-text">
              Open product page →
            </Link>
          </section>
        )}

        <ScanButton label="Scan another" title="Scan to restock" className="w-full" onCode={onRescan} />
      </div>
    </div>
  );
}

function VariantRestockRow({ variant, onDone }: { variant: Variant; onDone: (qty: number) => Promise<void> }) {
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (qty: number) =>
      apiFetch(`/api/inventory/${variant.id}/add-stock`, {
        method: 'POST',
        body: JSON.stringify({ quantity: qty, reason: 'Restock (barcode scan)' })
      }),
    onSuccess: async (_data, qty) => {
      setQuantity('');
      await onDone(qty);
    },
    onError: (err) => setError(err.message)
  });

  return (
    <li className="rounded border border-line p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{variant.variantLabel}</p>
          <p className="text-sm text-muted">{variant.currentStock} units</p>
        </div>
        <StockBadge status={variant.status} />
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          const qty = Number(quantity);
          if (!Number.isInteger(qty) || qty <= 0) {
            setError('Enter a whole number above zero.');
            return;
          }
          mutation.mutate(qty);
        }}
      >
        <input
          inputMode="numeric"
          className="field flex-1"
          placeholder="Qty to add"
          aria-label={`Quantity to add to ${variant.variantLabel}`}
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <button type="submit" disabled={mutation.isPending} className="btn-primary shrink-0">
          {mutation.isPending ? 'Adding…' : 'Add'}
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm font-medium text-danger-text">{error}</p>}
    </li>
  );
}

function AddVariantForm({ productId, onDone }: { productId: string; onDone: (label: string) => Promise<void> }) {
  const [form, setForm] = useState({ variantLabel: '', initialStock: '' });
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (body: { variantLabel: string; initialStock: number }) =>
      apiFetch(`/api/products/${productId}/variants`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: async (_data, body) => {
      setForm({ variantLabel: '', initialStock: '' });
      await onDone(body.variantLabel);
    },
    onError: (err) => setError(err.message)
  });

  return (
    <form
      className="space-y-2 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const variantLabel = form.variantLabel.trim();
        const initialStock = form.initialStock.trim() ? Number(form.initialStock) : 0;
        if (!variantLabel) { setError('Variant label is required.'); return; }
        if (!Number.isInteger(initialStock) || initialStock < 0) { setError('Opening stock must be a whole number.'); return; }
        mutation.mutate({ variantLabel, initialStock });
      }}
    >
      <p className="text-sm font-medium text-ink">Add a variant</p>
      <input className="field" placeholder='e.g. "Black / XL"' value={form.variantLabel}
        onChange={(e) => setForm((f) => ({ ...f, variantLabel: e.target.value }))} />
      <input inputMode="numeric" className="field" placeholder="Opening stock" value={form.initialStock}
        onChange={(e) => setForm((f) => ({ ...f, initialStock: e.target.value }))} />
      {error && <p role="alert" className="text-sm font-medium text-danger-text">{error}</p>}
      <button type="submit" disabled={mutation.isPending} className="btn-secondary w-full">
        {mutation.isPending ? 'Adding…' : 'Add variant'}
      </button>
    </form>
  );
}
