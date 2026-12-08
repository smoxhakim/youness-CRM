'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, ApiClientError, type Product, type Variant } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { ScanButton } from '@/components/scan-button';

type SaleType = 'UNIT' | 'WHOLESALE';

/**
 * Employee "Scan" in the New Sale product step: scan a code, pick a variant
 * and quantity, add it to the cart. It only touches the client-side cart, so
 * the sale is still submitted as variant ids and quantities and priced by the
 * server. Prices shown mirror the sale type already chosen; scanning never
 * changes it.
 */
export function ScanToCartButton({
  saleType,
  inCartQty,
  onAdd,
  onViewCart
}: {
  saleType: SaleType;
  /** Quantity of this variant already in the cart. */
  inCartQty: (variantId: string) => number;
  onAdd: (product: Product, variant: Variant, quantity: number) => void;
  onViewCart: () => void;
}) {
  const [code, setCode] = useState<string | null>(null);
  // Bumped on every scan so scanning the same code again reopens a fresh panel.
  const [scanId, setScanId] = useState(0);

  function handleCode(next: string) {
    setCode(next);
    setScanId((n) => n + 1);
  }

  return (
    <>
      <ScanButton
        label="Scan"
        title="Scan to add to cart"
        aria-label="Scan a barcode to add to cart"
        className="h-12 shrink-0 px-6 text-base"
        onCode={handleCode}
      />
      {code && (
        <ScanToCartPanel
          key={`${code}-${scanId}`}
          barcode={code}
          saleType={saleType}
          inCartQty={inCartQty}
          onAdd={onAdd}
          onClose={() => setCode(null)}
          onRescan={handleCode}
          onViewCart={() => {
            setCode(null);
            onViewCart();
          }}
        />
      )}
    </>
  );
}

function ScanToCartPanel({
  barcode,
  saleType,
  inCartQty,
  onAdd,
  onClose,
  onRescan,
  onViewCart
}: {
  barcode: string;
  saleType: SaleType;
  inCartQty: (variantId: string) => number;
  onAdd: (product: Product, variant: Variant, quantity: number) => void;
  onClose: () => void;
  onRescan: (code: string) => void;
  onViewCart: () => void;
}) {
  const [added, setAdded] = useState<string | null>(null);

  const lookup = useQuery({
    queryKey: ['product-lookup', barcode],
    queryFn: () => apiFetch<{ product: Product }>(`/api/products/lookup?${new URLSearchParams({ barcode })}`),
    retry: false,
    staleTime: 0
  });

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
          <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
            No product with this barcode. Ask an admin to register it.
          </p>
        )}

        {lookup.error && !notFound && (
          <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{lookup.error.message}</p>
        )}

        {added ? (
          <div className="space-y-3">
            <p role="status" className="rounded bg-tint-ok px-4 py-3 text-sm font-semibold text-accent-text">
              ✓ {added}
            </p>
            <div className="flex gap-2">
              <ScanButton label="Scan next" title="Scan to add to cart" className="h-14 flex-1 text-base" onCode={onRescan} />
              <button type="button" onClick={onViewCart} className="btn-primary h-14 flex-1 text-base">
                View cart
              </button>
            </div>
          </div>
        ) : (
          product && (
            <VariantPicker
              product={product}
              saleType={saleType}
              inCartQty={inCartQty}
              onAdd={(variant, quantity) => {
                onAdd(product, variant, quantity);
                setAdded(`Added ${quantity} × ${product.name} · ${variant.variantLabel}`);
              }}
            />
          )
        )}

        {!added && (notFound || lookup.error || product?.status === 'ARCHIVED') && (
          <ScanButton label="Scan another" title="Scan to add to cart" className="h-14 w-full text-base" onCode={onRescan} />
        )}
      </div>
    </div>
  );
}

/**
 * Product header, variant choice, quantity stepper and add button. Shared by
 * the scan panel and the showcase's sell sheet. The stepper is capped at the
 * variant's stock minus what the cart already holds.
 */
export function VariantPicker({
  product,
  saleType,
  inCartQty,
  onAdd,
  addLabel = 'Add to cart'
}: {
  product: Product;
  saleType: SaleType;
  inCartQty: (variantId: string) => number;
  onAdd: (variant: Variant, quantity: number) => void;
  addLabel?: string;
}) {
  // Stock still free to sell: what the server holds minus what this cart already takes.
  const free = (v: Variant) => Math.max(0, v.currentStock - inCartQty(v.id));
  const sellable = product.variants.filter((v) => free(v) > 0);

  const [variantId, setVariantId] = useState<string | null>(sellable.length === 1 ? sellable[0].id : null);
  const [quantity, setQuantity] = useState(1);

  const price = saleType === 'WHOLESALE' ? product.wholesalePrice : product.unitPrice;
  const selected = product.variants.find((v) => v.id === variantId) ?? null;
  const max = selected ? free(selected) : 0;
  const qty = Math.min(Math.max(1, quantity), Math.max(1, max));

  return (
    <section className="card space-y-3">
      <div className="flex items-start gap-3">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt="" loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded object-cover" />
        ) : (
          <div className="h-16 w-16 shrink-0 rounded bg-panel-2" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-ink">{product.name}</p>
          <p className="truncate text-sm text-muted">{product.sku}</p>
          <p className="mt-1 font-bold tabular-nums text-ink">
            {formatMoney(price)}
            <span className="ml-1 text-xs font-medium text-muted">
              {saleType === 'WHOLESALE' ? 'wholesale' : 'unit'} price
            </span>
          </p>
        </div>
      </div>

      {product.status === 'ARCHIVED' ? (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          This product is archived and cannot be sold.
        </p>
      ) : product.variants.length === 0 ? (
        <p className="text-sm text-muted">This product has no variants yet.</p>
      ) : (
        <>
          <ul className="space-y-2" role="radiogroup" aria-label="Variant">
            {product.variants.map((variant) => {
              const left = free(variant);
              const isSelected = variant.id === variantId;
              return (
                <li key={variant.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={left === 0}
                    onClick={() => { setVariantId(variant.id); setQuantity(1); }}
                    className={`flex min-h-touch w-full items-center justify-between rounded border px-3 py-3 text-left disabled:opacity-40 ${
                      isSelected ? 'border-accent bg-tint-ok' : 'border-line'
                    }`}
                  >
                    <span className="text-sm font-medium text-ink">{variant.variantLabel}</span>
                    <span className="text-sm text-muted">{left === 0 ? 'Sold out' : `${left} left`}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {sellable.length === 0 ? (
            <p className="text-sm font-medium text-muted">Every variant is sold out or already in the cart.</p>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-ink">Quantity</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={!selected || qty <= 1}
                    onClick={() => setQuantity(qty - 1)}
                    className="h-12 w-12 rounded bg-panel-2 text-lg font-bold text-ink disabled:opacity-40"
                  >
                    −
                  </button>
                  <span className="w-12 text-center font-semibold tabular-nums text-ink">{selected ? qty : '–'}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={!selected || qty >= max}
                    onClick={() => setQuantity(Math.min(qty + 1, max))}
                    className="h-12 w-12 rounded bg-panel-2 text-lg font-bold text-ink disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              </div>

              {selected && (
                <div className="flex items-center justify-between border-t border-line pt-3">
                  <span className="text-sm font-medium text-muted">Line total</span>
                  <span className="text-lg font-bold tabular-nums text-ink">
                    {formatMoney((Number(price) * qty).toFixed(2))}
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={!selected || max === 0}
                onClick={() => selected && onAdd(selected, Math.min(qty, max))}
                className="btn-primary h-14 w-full text-base disabled:opacity-50"
              >
                {selected
                  ? `${addLabel} · ${formatMoney((Number(price) * qty).toFixed(2))}`
                  : 'Pick a variant'}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
