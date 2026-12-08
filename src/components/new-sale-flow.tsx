'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Customer, type Product, type Variant } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { createCustomerSchema } from '@/lib/schemas/customer';
import { ScanToCartButton } from '@/components/scan-sale';
import { SwitchSaleTypeDialog, priceFor, useSaleCart, type CartLine, type SaleType } from '@/components/sale-cart';

type SaleStep = 'TYPE' | 'PRODUCTS' | 'CUSTOMER' | 'REVIEW' | 'DONE';

function lineTotal(line: CartLine) {
  return (Number(line.unitPrice) * line.quantity).toFixed(2);
}

/**
 * The whole sale flow, shared by the employee screen (/new-sale) and the admin
 * screen (/admin/new-sale). Only the link to the finished sale differs, so it
 * opens inside the shell the seller is already in. Who the sale belongs to is
 * never decided here: /api/sales takes it from the session.
 *
 * The cart is the shared one from SaleCartProvider, so items added from the
 * product showcase are already here. `/new-sale?step=cart` (the showcase's
 * "View cart") opens straight on the cart.
 */
export function NewSaleFlow({ salesBasePath }: { salesBasePath: string }) {
  const queryClient = useQueryClient();

  const shared = useSaleCart();
  const { saleType, lines: cart } = shared;

  const [step, setStep] = useState<SaleStep>('TYPE');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [completedSaleId, setCompletedSaleId] = useState<string | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<string | null>(null);
  // The cart is cleared once the sale commits, so the receipt keeps its own copy.
  const [completed, setCompleted] = useState<{ total: string; unitCount: number } | null>(null);
  const [pendingType, setPendingType] = useState<SaleType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focusCart, setFocusCart] = useState(false);

  const cartTotal = completed?.total ?? shared.total;
  const unitCount = completed?.unitCount ?? shared.unitCount;

  // A cart that already holds items (from the showcase, or restored after a
  // reload) skips the type question, once. Back still reaches it.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || step !== 'TYPE' || !saleType || cart.length === 0) return;
    resumed.current = true;
    setFocusCart(new URLSearchParams(window.location.search).get('step') === 'cart');
    setStep('PRODUCTS');
  }, [step, saleType, cart.length]);

  function chooseType(next: SaleType) {
    if (cart.length > 0 && saleType && saleType !== next) {
      setPendingType(next);
      return;
    }
    shared.setSaleType(next);
    setStep('PRODUCTS');
  }

  const saleMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sale: { id: string; invoice: { invoiceNumber: string } | null } }>('/api/sales', {
        method: 'POST',
        body: JSON.stringify({
          saleType,
          customerId: customer?.id,
          // Only ids and quantities. The server prices the sale.
          items: cart.map((l) => ({ variantId: l.variantId, quantity: l.quantity }))
        })
      }),
    onSuccess: async ({ sale }) => {
      setCompleted({ total: shared.total, unitCount: shared.unitCount });
      shared.clear();
      setCompletedSaleId(sale.id);
      setCompletedInvoice(sale.invoice?.invoiceNumber ?? null);
      setStep('DONE');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] }),
        // Only an admin has these cached, but an admin can now sell too.
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['stock-movements'] }),
        queryClient.invalidateQueries({ queryKey: ['activity'] })
      ]);
    },
    onError: (err) => setError(err.message)
  });

  function reset() {
    setStep('TYPE');
    shared.clear();
    setCompleted(null);
    setCustomer(null);
    setCompletedSaleId(null);
    setCompletedInvoice(null);
    setError(null);
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-ink">New sale</h1>
        {saleType && step !== 'DONE' && (
          <span className="rounded-full bg-tint-ok px-3 py-1 text-xs font-bold text-accent-text">
            {saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
          </span>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error}
        </p>
      )}

      {step === 'TYPE' && (
        <section className="space-y-3">
          <p className="text-sm text-muted">What kind of sale is this?</p>
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => chooseType('UNIT')}
              className="card flex h-24 flex-col items-start justify-center text-left transition active:scale-[0.99] hover:border-accent"
            >
              <span className="text-lg font-bold text-ink">Unit sale</span>
              <span className="text-sm text-muted">Individual items, retail price</span>
            </button>
            <button
              type="button"
              onClick={() => chooseType('WHOLESALE')}
              className="card flex h-24 flex-col items-start justify-center text-left transition active:scale-[0.99] hover:border-accent"
            >
              <span className="text-lg font-bold text-ink">Wholesale sale</span>
              <span className="text-sm text-muted">Bulk quantities, wholesale price</span>
            </button>
          </div>
          {pendingType && (
            <SwitchSaleTypeDialog
              next={pendingType}
              onCancel={() => setPendingType(null)}
              onConfirm={() => {
                shared.clear();
                shared.setSaleType(pendingType);
                setPendingType(null);
                setStep('PRODUCTS');
              }}
            />
          )}
        </section>
      )}

      {step === 'PRODUCTS' && saleType && (
        <ProductStep
          saleType={saleType}
          cart={cart}
          setCart={shared.setLines}
          onAdd={(product, variant, quantity) => shared.add(product, variant, quantity, saleType)}
          focusCart={focusCart}
          onBack={() => setStep('TYPE')}
          onNext={() => { setError(null); setStep('CUSTOMER'); }}
          cartTotal={cartTotal}
          unitCount={unitCount}
        />
      )}

      {step === 'CUSTOMER' && (
        <CustomerStep
          selected={customer}
          onSelect={setCustomer}
          onBack={() => setStep('PRODUCTS')}
          onNext={() => { setError(null); setStep('REVIEW'); }}
        />
      )}

      {step === 'REVIEW' && saleType && customer && (
        <section className="space-y-4">
          <div className="card space-y-1">
            <p className="text-xs font-medium text-muted">Customer</p>
            <p className="font-semibold text-ink">{customer.name}</p>
            {customer.businessName && <p className="text-sm text-muted">{customer.businessName}</p>}
            <p className="text-sm text-muted">{customer.phone}</p>
          </div>

          <div className="card space-y-3">
            <p className="text-xs font-medium text-muted">
              {saleType === 'WHOLESALE' ? 'Wholesale prices' : 'Unit prices'}
            </p>
            <ul className="space-y-2">
              {cart.map((line) => (
                <li key={line.variantId} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{line.productName}</p>
                    <p className="text-muted">
                      {line.variantLabel} · {line.quantity} × {formatMoney(line.unitPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-ink">
                    {formatMoney(lineTotal(line))}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-line pt-3">
              <span className="font-semibold text-ink">Total</span>
              <span className="text-xl font-bold tabular-nums text-ink">
                {formatMoney(cartTotal)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={saleMutation.isPending}
            onClick={() => { setError(null); saleMutation.mutate(); }}
            className="btn-primary h-14 w-full text-base"
          >
            {saleMutation.isPending ? 'Completing…' : `Confirm sale · ${formatMoney(cartTotal)}`}
          </button>
          <button type="button" className="btn-secondary w-full" onClick={() => setStep('CUSTOMER')}>
            Back
          </button>
        </section>
      )}

      {step === 'DONE' && (
        <section className="space-y-4">
          {/* The peak of the flow: the employee needs to know it worked from
              arm's length, without reading. */}
          <div className="tile-hero text-center">
            <p className="text-4xl font-extrabold leading-none" aria-hidden>✓</p>
            <p className="mt-2.5 font-cond text-[23px] font-bold uppercase tracking-[.05em]">
              Sale completed
            </p>
            <p className="num-hero mt-3">{formatMoney(cartTotal)}</p>
            <p className="mt-1.5 text-[10.5px] uppercase tracking-[.08em] opacity-60">
              {unitCount} {unitCount === 1 ? 'unit' : 'units'} · stock updated
            </p>
          </div>

          {completedSaleId && (
            <div className="card space-y-3">
              <div>
                <p className="text-xs font-medium text-muted">Invoice</p>
                <p className="font-semibold text-ink">{completedInvoice ?? 'Generated'}</p>
              </div>
              <div className="flex gap-2">
                <a
                  href={`/api/invoices/${completedSaleId}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary flex-1"
                >
                  View
                </a>
                <a href={`/api/invoices/${completedSaleId}/pdf?download=1`} className="btn-primary flex-1">
                  Download
                </a>
              </div>
            </div>
          )}

          {completedSaleId && (
            <Link href={`${salesBasePath}/${completedSaleId}`} className="btn-secondary flex w-full">
              View this sale
            </Link>
          )}
          <button type="button" onClick={reset} className="btn-primary h-14 w-full text-base">
            Start another sale
          </button>
        </section>
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */

function ProductStep({
  saleType, cart, setCart, onAdd, focusCart, onBack, onNext, cartTotal, unitCount
}: {
  saleType: SaleType;
  cart: CartLine[];
  setCart: React.Dispatch<React.SetStateAction<CartLine[]>>;
  onAdd: (product: Product, variant: Variant, quantity: number) => void;
  focusCart: boolean;
  onBack: () => void;
  onNext: () => void;
  cartTotal: string;
  unitCount: number;
}) {
  const [q, setQ] = useState('');
  const [openProduct, setOpenProduct] = useState<Product | null>(null);
  const cartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (focusCart) cartRef.current?.scrollIntoView({ block: 'start' });
  }, [focusCart]);

  const { data, isPending } = useQuery({
    queryKey: ['products', q],
    queryFn: () =>
      apiFetch<{ products: Product[] }>(`/api/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  });

  const products = data?.products ?? [];

  function addToCart(product: Product, variant: Variant, quantity: number) {
    // The shared cart combines lines per variant, which is what the API requires.
    onAdd(product, variant, quantity);
    setOpenProduct(null);
  }

  return (
    <section className="space-y-3">
      <div className="flex gap-2">
        <input
          type="search"
          className="field min-w-0 flex-1"
          placeholder="Search product or SKU"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <ScanToCartButton
          saleType={saleType}
          inCartQty={(variantId) => cart.find((l) => l.variantId === variantId)?.quantity ?? 0}
          onAdd={addToCart}
          onViewCart={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        />
      </div>

      {cart.length > 0 && (
        <div ref={cartRef} className="card scroll-mt-4 space-y-2">
          <p className="text-xs font-medium text-muted">
            Cart · {unitCount} {unitCount === 1 ? 'unit' : 'units'}
          </p>
          <ul className="space-y-2">
            {cart.map((line) => (
              <li key={line.variantId} className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{line.productName}</p>
                  <p className="text-xs text-muted">
                    {line.variantLabel} · {formatMoney(line.unitPrice)} each
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    className="h-9 w-9 rounded bg-panel-2 text-lg font-bold text-ink"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((l) => (l.variantId === line.variantId ? { ...l, quantity: l.quantity - 1 } : l))
                          .filter((l) => l.quantity > 0)
                      )
                    }
                  >
                    −
                  </button>
                  <span className="w-10 text-center text-sm font-semibold tabular-nums">{line.quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={line.quantity >= line.availableStock}
                    className="h-9 w-9 rounded bg-panel-2 text-lg font-bold text-ink disabled:opacity-40"
                    onClick={() =>
                      setCart((prev) =>
                        prev.map((l) =>
                          l.variantId === line.variantId
                            ? { ...l, quantity: Math.min(l.quantity + 1, l.availableStock) }
                            : l
                        )
                      )
                    }
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-line pt-2">
            <span className="text-sm font-semibold text-ink">Total</span>
            <span className="font-bold tabular-nums text-ink">{formatMoney(cartTotal)}</span>
          </div>
        </div>
      )}

      {isPending && <p className="text-sm text-muted">Loading products…</p>}

      <ul className="space-y-2">
        {products.map((product) => (
          <li key={product.id} className="card">
            {/* The variant buttons are siblings of this one, never descendants:
                a <button> inside a <button> is invalid HTML and swallows clicks. */}
            <button
              type="button"
              onClick={() => setOpenProduct(openProduct?.id === product.id ? null : product)}
              aria-expanded={openProduct?.id === product.id}
              className="w-full text-left transition active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{product.name}</p>
                  <p className="truncate text-sm text-muted">{product.sku}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-ink">
                  {formatMoney(priceFor(product, saleType))}
                </p>
              </div>
            </button>

            {openProduct?.id === product.id && (
              <div className="mt-3 space-y-2 border-t border-line pt-3">
                {product.variants.length === 0 && (
                  <p className="text-sm text-muted">This product has no variants yet.</p>
                )}
                {product.variants.map((variant) => {
                  const inCart = cart.find((l) => l.variantId === variant.id)?.quantity ?? 0;
                  const soldOut = variant.currentStock - inCart <= 0;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={soldOut}
                      onClick={() => addToCart(product, variant, 1)}
                      className="flex w-full items-center justify-between rounded border border-line px-3 py-3 text-left disabled:opacity-40"
                    >
                      <span className="text-sm font-medium text-ink">{variant.variantLabel}</span>
                      <span className="text-sm text-muted">
                        {soldOut ? 'Sold out' : `${variant.currentStock - inCart} left`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" onClick={onBack}>Back</button>
        <button type="button" className="btn-primary flex-1 disabled:opacity-50" disabled={cart.length === 0} onClick={onNext}>
          Next: customer
        </button>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

function CustomerStep({
  selected, onSelect, onBack, onNext
}: {
  selected: Customer | null;
  onSelect: (customer: Customer) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', businessName: '', city: '' });
  const [formError, setFormError] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['customers', q],
    queryFn: () =>
      apiFetch<{ customers: Customer[] }>(`/api/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  });

  const createMutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ customer: Customer }>('/api/customers', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: async ({ customer }) => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      onSelect(customer);
      setCreating(false);
    },
    onError: (err) => setFormError(err.message)
  });

  const customers = data?.customers ?? [];

  return (
    <section className="space-y-3">
      {selected && (
        <div className="card border-accent bg-tint-ok">
          <p className="text-xs font-medium text-accent-text">Selected</p>
          <p className="font-semibold text-ink">{selected.name}</p>
          <p className="text-sm text-muted">{selected.phone}</p>
        </div>
      )}

      {!creating && (
        <>
          <input
            type="search"
            className="field"
            placeholder="Search customer by name or phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button type="button" className="btn-secondary w-full" onClick={() => { setCreating(true); setFormError(null); }}>
            New customer
          </button>

          <ul className="space-y-2">
            {customers.map((customer) => (
              <li key={customer.id}>
                <button
                  type="button"
                  onClick={() => onSelect(customer)}
                  className={`card w-full text-left transition ${
                    selected?.id === customer.id ? 'border-accent' : 'hover:border-accent'
                  }`}
                >
                  <p className="truncate font-semibold text-ink">{customer.name}</p>
                  {customer.businessName && (
                    <p className="truncate text-sm text-muted">{customer.businessName}</p>
                  )}
                  <p className="truncate text-sm text-muted">{customer.phone}</p>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {creating && (
        <form
          className="card space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setFormError(null);
            const parsed = createCustomerSchema.safeParse(form);
            if (!parsed.success) {
              setFormError(parsed.error.issues[0]?.message ?? 'Check the form.');
              return;
            }
            createMutation.mutate(parsed.data);
          }}
        >
          <p className="font-semibold text-ink">New customer</p>
          <input className="field" placeholder="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <input className="field" type="tel" inputMode="tel" placeholder="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <input className="field" placeholder="Shop (optional)" value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} />
          <input className="field" placeholder="City (optional)" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          {formError && (
            <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{formError}</p>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => setCreating(false)}>Cancel</button>
            <button type="submit" disabled={createMutation.isPending} className="btn-primary flex-1">
              {createMutation.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {!creating && (
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex-1" onClick={onBack}>Back</button>
          <button type="button" className="btn-primary flex-1 disabled:opacity-50" disabled={!selected} onClick={onNext}>
            Review
          </button>
        </div>
      )}
    </section>
  );
}
