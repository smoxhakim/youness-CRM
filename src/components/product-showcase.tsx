'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { apiFetch, ApiClientError, type Product } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { stockStatus } from '@/lib/stock';
import { StockBadge } from '@/components/stock-badge';
import { ScanButton } from '@/components/scan-button';
import { VariantPicker } from '@/components/scan-sale';
import { SwitchSaleTypeDialog, useSaleCart, type SaleType } from '@/components/sale-cart';

type Role = 'SUPER_ADMIN' | 'EMPLOYEE';
type ShowcasePage = { products: Product[]; nextPage: number | null; categories: string[] };

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return debounced;
}

/**
 * The home screen for admins and employees: browse, search or scan, then sell
 * straight from a card. Items go into the shared sale cart, and "View cart"
 * hands over to the New Sale flow for customer and confirmation. Cost appears
 * only when the server sent it, which it does for admins alone.
 */
export function ProductShowcase({ role }: { role: Role }) {
  const isAdmin = role === 'SUPER_ADMIN';
  const newSaleHref = isAdmin ? '/admin/new-sale' : '/new-sale';
  const cart = useSaleCart();

  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [category, setCategory] = useState<string | null>(null);
  const [inStockOnly, setInStockOnly] = useState(false);

  const [sheet, setSheet] = useState<{ product: Product; saleType: SaleType } | null>(null);
  const [pendingSwitch, setPendingSwitch] = useState<{ product: Product; saleType: SaleType } | null>(null);
  const [scanned, setScanned] = useState<{ code: string; id: number } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const list = useInfiniteQuery({
    // Under 'products' so a completed sale's invalidation refreshes stock here.
    queryKey: ['products', 'showcase', { q, category, inStockOnly }],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ page: String(pageParam) });
      if (q) params.set('q', q);
      if (category) params.set('category', category);
      if (inStockOnly) params.set('inStock', 'true');
      return apiFetch<ShowcasePage>(`/api/products/showcase?${params}`);
    },
    getNextPageParam: (last) => last.nextPage ?? undefined
  });

  const products = list.data?.pages.flatMap((p) => p.products) ?? [];
  const categories = list.data?.pages[0]?.categories ?? [];

  // Load the next 24 as the end of the grid scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = list;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  function sell(product: Product, saleType: SaleType) {
    setScanned(null);
    if (cart.lines.length > 0 && cart.saleType && cart.saleType !== saleType) {
      setPendingSwitch({ product, saleType });
      return;
    }
    setSheet({ product, saleType });
  }

  return (
    <section className={`space-y-3 ${cart.lines.length > 0 ? 'pb-20' : ''}`}>
      <div className="flex gap-2">
        <input
          type="search"
          className="field min-w-0 flex-1"
          placeholder="Name, SKU, category or barcode"
          aria-label="Search products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <ScanButton
          label="Scan"
          title="Scan a product"
          aria-label="Scan a product barcode"
          className="h-12 shrink-0 px-5"
          onCode={(code) => setScanned((s) => ({ code, id: (s?.id ?? 0) + 1 }))}
        />
      </div>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter products">
        <button
          type="button"
          aria-pressed={inStockOnly}
          onClick={() => setInStockOnly((v) => !v)}
          className={inStockOnly ? 'chip chip-on' : 'chip'}
        >
          In stock only
        </button>
        <span className="w-px shrink-0 bg-line" aria-hidden />
        <button
          type="button"
          aria-pressed={category === null}
          onClick={() => setCategory(null)}
          className={category === null ? 'chip chip-on' : 'chip'}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={category === c}
            onClick={() => setCategory(category === c ? null : c)}
            className={category === c ? 'chip chip-on' : 'chip'}
          >
            {c}
          </button>
        ))}
      </div>

      {flash && (
        <p role="status" className="rounded bg-tint-ok px-4 py-3 text-sm font-semibold text-accent-text">
          ✓ {flash}
        </p>
      )}

      {list.error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {list.error.message}
        </p>
      )}
      {list.isPending && <p className="text-sm text-muted">Loading products…</p>}
      {!list.isPending && products.length === 0 && !list.error && (
        <p className="card text-sm text-muted">No products match.</p>
      )}

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} onSell={sell} />
          </li>
        ))}
      </ul>

      <div ref={sentinel} />
      {hasNextPage && (
        <button
          type="button"
          className="btn-secondary w-full"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}

      {cart.lines.length > 0 && (
        <div className={`fixed inset-x-0 z-30 px-3 pb-2 ${isAdmin ? 'above-nav lg:bottom-0' : 'above-nav'}`}>
          <Link
            href={`${newSaleHref}?step=cart`}
            className="mx-auto flex h-14 max-w-lg items-center justify-between gap-3 rounded bg-accent px-4 text-accent-ink shadow-card"
          >
            <span className="min-w-0 truncate text-sm font-semibold">
              <span className="tabular">{cart.unitCount}</span> {cart.unitCount === 1 ? 'item' : 'items'} ·{' '}
              <span className="tabular font-extrabold">{formatMoney(cart.total)}</span>
              <span className="ml-2 text-xs uppercase tracking-[.08em] opacity-70">
                {cart.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
              </span>
            </span>
            <span className="shrink-0 font-cond text-sm font-extrabold uppercase tracking-[.08em]">View cart ›</span>
          </Link>
        </div>
      )}

      {scanned && (
        <ScanResultPanel
          key={scanned.id}
          code={scanned.code}
          isAdmin={isAdmin}
          onClose={() => setScanned(null)}
          onSell={sell}
        />
      )}

      {sheet && (
        <SellSheet
          product={sheet.product}
          saleType={sheet.saleType}
          onClose={() => setSheet(null)}
          onAdded={(text) => {
            setSheet(null);
            setFlash(text);
          }}
        />
      )}

      {pendingSwitch && (
        <SwitchSaleTypeDialog
          next={pendingSwitch.saleType}
          onCancel={() => setPendingSwitch(null)}
          onConfirm={() => {
            cart.clear();
            setSheet(pendingSwitch);
            setPendingSwitch(null);
          }}
        />
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Vercel Blob photos go through the image optimizer at thumbnail size. Local
 * dev uploads cannot: /uploads sits behind the auth middleware and the
 * optimizer fetches without the user's cookie, so those stay plain lazy <img>.
 */
function canOptimize(url: string) {
  try {
    return new URL(url).hostname.endsWith('.public.blob.vercel-storage.com');
  } catch {
    return false;
  }
}

function ProductPhoto({ product }: { product: Product }) {
  if (!product.imageUrl) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-t bg-panel-2" aria-hidden>
        <span className="font-cond text-2xl font-bold uppercase text-faint">{product.name.slice(0, 2)}</span>
      </div>
    );
  }
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-t bg-panel-2">
      {canOptimize(product.imageUrl) ? (
        <Image
          src={product.imageUrl}
          alt=""
          fill
          sizes="(min-width: 1280px) 220px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="object-cover"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
      )}
    </div>
  );
}

function ProductCard({ product, onSell }: { product: Product; onSell: (p: Product, t: SaleType) => void }) {
  const status = stockStatus(product.totalStock, product.minStockLevel);
  const out = status === 'OUT_OF_STOCK';
  const hasCost = product.costPrice !== undefined;

  return (
    <article className="flex h-full flex-col rounded border border-line bg-panel shadow-card">
      <ProductPhoto product={product} />
      <div className="flex flex-1 flex-col gap-2 p-2.5">
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-tight text-ink">{product.name}</p>
          <p className="mt-0.5 truncate text-xs text-muted">{product.category}</p>
        </div>

        <dl className="space-y-0.5 text-xs">
          <div className="flex items-baseline justify-between gap-1">
            <dt className="text-muted">Unit</dt>
            <dd className="tabular font-bold text-ink">{formatMoney(product.unitPrice)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-1">
            <dt className="text-muted">Wholesale</dt>
            <dd className="tabular font-bold text-ink">{formatMoney(product.wholesalePrice)}</dd>
          </div>
          {hasCost && (
            <div className="flex items-baseline justify-between gap-1">
              <dt className="text-muted">Cost</dt>
              <dd className="tabular text-muted">{product.costPrice ? formatMoney(product.costPrice) : '—'}</dd>
            </div>
          )}
        </dl>

        <div className="mt-auto flex items-center justify-between gap-1">
          <StockBadge status={status} />
          <span className="tabular text-xs font-semibold text-muted">{product.totalStock}</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={out}
            onClick={() => onSell(product, 'UNIT')}
            className="btn-secondary h-11 min-h-[44px] min-w-0 px-1 text-[12px] tracking-[.03em]"
            aria-label={`Sell ${product.name} at unit price`}
          >
            Unit
          </button>
          <button
            type="button"
            disabled={out}
            onClick={() => onSell(product, 'WHOLESALE')}
            className="btn-primary h-11 min-h-[44px] min-w-0 px-1 text-[12px] tracking-[.03em]"
            aria-label={`Sell ${product.name} at wholesale price`}
          >
            Wholesale
          </button>
        </div>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */

function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default" onClick={onClose} tabIndex={-1} />
      <div className="relative max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-lg bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:rounded-lg">
        {children}
      </div>
    </div>
  );
}

function SellSheet({
  product,
  saleType,
  onClose,
  onAdded
}: {
  product: Product;
  saleType: SaleType;
  onClose: () => void;
  onAdded: (text: string) => void;
}) {
  const cart = useSaleCart();
  return (
    <Sheet label={`Sell ${product.name}`} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <span className="pill-solid">{saleType === 'WHOLESALE' ? 'Wholesale sale' : 'Unit sale'}</span>
        <button type="button" onClick={onClose} className="touch-target shrink-0 rounded bg-panel-2 px-4 text-sm font-semibold text-ink">
          Close
        </button>
      </div>
      <VariantPicker
        product={product}
        saleType={saleType}
        inCartQty={cart.inCartQty}
        addLabel="Add to sale"
        onAdd={(variant, quantity) => {
          cart.add(product, variant, quantity, saleType);
          onAdded(`Added ${quantity} × ${product.name} · ${variant.variantLabel}`);
        }}
      />
    </Sheet>
  );
}

function ScanResultPanel({
  code,
  isAdmin,
  onClose,
  onSell
}: {
  code: string;
  isAdmin: boolean;
  onClose: () => void;
  onSell: (p: Product, t: SaleType) => void;
}) {
  const lookup = useQuery({
    queryKey: ['product-lookup', code],
    queryFn: () => apiFetch<{ product: Product }>(`/api/products/lookup?${new URLSearchParams({ barcode: code })}`),
    retry: false,
    staleTime: 0
  });
  const notFound = lookup.error instanceof ApiClientError && lookup.error.status === 404;
  const product = lookup.data?.product;

  return (
    <Sheet label="Scanned product" onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">Scanned code</p>
          <p className="truncate font-mono text-sm font-semibold text-ink">{code}</p>
        </div>
        <button type="button" onClick={onClose} className="touch-target shrink-0 rounded bg-panel-2 px-4 text-sm font-semibold text-ink">
          Close
        </button>
      </div>

      {lookup.isPending && <p className="text-sm text-muted">Looking up…</p>}

      {notFound &&
        (isAdmin ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">No product has this barcode yet.</p>
            <Link href={`/admin/products/new?${new URLSearchParams({ barcode: code })}`} className="btn-primary btn-tall flex w-full">
              Create product
            </Link>
          </div>
        ) : (
          <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
            No product with this barcode. Ask an admin to register it.
          </p>
        ))}

      {lookup.error && !notFound && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {lookup.error.message}
        </p>
      )}

      {product && product.status === 'ARCHIVED' && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {product.name} is archived and cannot be sold.
        </p>
      )}

      {product && product.status === 'ACTIVE' && (
        <div className="mx-auto max-w-[220px]">
          <ProductCard product={product} onSell={onSell} />
        </div>
      )}
    </Sheet>
  );
}
