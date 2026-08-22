'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Customer, type Product, type Variant } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { createCustomerSchema } from '@/lib/schemas/customer';

type SaleStep = 'TYPE' | 'PRODUCTS' | 'CUSTOMER' | 'REVIEW' | 'DONE';
type SaleType = 'UNIT' | 'WHOLESALE';

type CartLine = {
  variantId: string;
  variantLabel: string;
  productId: string;
  productName: string;
  unitPrice: string;
  quantity: number;
  availableStock: number;
};

/** The price the server will apply, mirrored here so the employee sees the real figure. */
function priceFor(product: Product, saleType: SaleType) {
  return saleType === 'WHOLESALE' ? product.wholesalePrice : product.unitPrice;
}

function lineTotal(line: CartLine) {
  return (Number(line.unitPrice) * line.quantity).toFixed(2);
}

export default function NewSalePage() {
  const queryClient = useQueryClient();

  const [step, setStep] = useState<SaleStep>('TYPE');
  const [saleType, setSaleType] = useState<SaleType | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [completedSaleId, setCompletedSaleId] = useState<string | null>(null);
  const [completedInvoice, setCompletedInvoice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cartTotal = useMemo(
    () => cart.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0).toFixed(2),
    [cart]
  );
  const unitCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);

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
      setCompletedSaleId(sale.id);
      setCompletedInvoice(sale.invoice?.invoiceNumber ?? null);
      setStep('DONE');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['sales'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory'] })
      ]);
    },
    onError: (err) => setError(err.message)
  });

  function reset() {
    setStep('TYPE');
    setSaleType(null);
    setCart([]);
    setCustomer(null);
    setCompletedSaleId(null);
    setCompletedInvoice(null);
    setError(null);
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">New sale</h1>
        {saleType && step !== 'DONE' && (
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
            {saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
          </span>
        )}
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      {step === 'TYPE' && (
        <section className="space-y-3">
          <p className="text-sm text-slate-500">What kind of sale is this?</p>
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => { setSaleType('UNIT'); setStep('PRODUCTS'); }}
              className="card flex h-24 flex-col items-start justify-center text-left transition active:scale-[0.99] hover:border-brand-300"
            >
              <span className="text-lg font-bold text-slate-900">Unit sale</span>
              <span className="text-sm text-slate-500">Individual items, retail price</span>
            </button>
            <button
              type="button"
              onClick={() => { setSaleType('WHOLESALE'); setStep('PRODUCTS'); }}
              className="card flex h-24 flex-col items-start justify-center text-left transition active:scale-[0.99] hover:border-brand-300"
            >
              <span className="text-lg font-bold text-slate-900">Wholesale sale</span>
              <span className="text-sm text-slate-500">Bulk quantities, wholesale price</span>
            </button>
          </div>
        </section>
      )}

      {step === 'PRODUCTS' && saleType && (
        <ProductStep
          saleType={saleType}
          cart={cart}
          setCart={setCart}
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
            <p className="text-xs font-medium text-slate-500">Customer</p>
            <p className="font-semibold text-slate-900">{customer.name}</p>
            {customer.businessName && <p className="text-sm text-slate-600">{customer.businessName}</p>}
            <p className="text-sm text-slate-500">{customer.phone}</p>
          </div>

          <div className="card space-y-3">
            <p className="text-xs font-medium text-slate-500">
              {saleType === 'WHOLESALE' ? 'Wholesale prices' : 'Unit prices'}
            </p>
            <ul className="space-y-2">
              {cart.map((line) => (
                <li key={line.variantId} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{line.productName}</p>
                    <p className="text-slate-500">
                      {line.variantLabel} · {line.quantity} × {formatMoney(line.unitPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                    {formatMoney(lineTotal(line))}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="font-semibold text-slate-900">Total</span>
              <span className="text-xl font-bold tabular-nums text-slate-900">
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
          <div className="card text-center">
            <p className="text-3xl" aria-hidden>✓</p>
            <p className="mt-2 text-lg font-bold text-slate-900">Sale completed</p>
            <p className="mt-1 text-sm text-slate-500">
              {unitCount} {unitCount === 1 ? 'unit' : 'units'} · {formatMoney(cartTotal)}
            </p>
            <p className="mt-1 text-sm text-slate-500">Stock has been updated.</p>
          </div>

          {completedSaleId && (
            <div className="card space-y-3">
              <div>
                <p className="text-xs font-medium text-slate-500">Invoice</p>
                <p className="font-semibold text-slate-900">{completedInvoice ?? 'Generated'}</p>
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
            <Link href={`/sales/${completedSaleId}`} className="btn-secondary flex w-full">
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
  saleType, cart, setCart, onBack, onNext, cartTotal, unitCount
}: {
  saleType: SaleType;
  cart: CartLine[];
  setCart: React.Dispatch<React.SetStateAction<CartLine[]>>;
  onBack: () => void;
  onNext: () => void;
  cartTotal: string;
  unitCount: number;
}) {
  const [q, setQ] = useState('');
  const [openProduct, setOpenProduct] = useState<Product | null>(null);

  const { data, isPending } = useQuery({
    queryKey: ['products', q],
    queryFn: () =>
      apiFetch<{ products: Product[] }>(`/api/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  });

  const products = data?.products ?? [];

  function addToCart(product: Product, variant: Variant, quantity: number) {
    setCart((prev) => {
      const existing = prev.find((l) => l.variantId === variant.id);
      // Combining rather than appending keeps the cart to one line per variant,
      // which is also what the API requires.
      if (existing) {
        return prev.map((l) =>
          l.variantId === variant.id
            ? { ...l, quantity: Math.min(l.quantity + quantity, variant.currentStock) }
            : l
        );
      }
      return [
        ...prev,
        {
          variantId: variant.id,
          variantLabel: variant.variantLabel,
          productId: product.id,
          productName: product.name,
          unitPrice: priceFor(product, saleType),
          quantity,
          availableStock: variant.currentStock
        }
      ];
    });
    setOpenProduct(null);
  }

  return (
    <section className="space-y-3">
      <input
        type="search"
        className="field"
        placeholder="Search product or SKU"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {cart.length > 0 && (
        <div className="card space-y-2">
          <p className="text-xs font-medium text-slate-500">
            Cart · {unitCount} {unitCount === 1 ? 'unit' : 'units'}
          </p>
          <ul className="space-y-2">
            {cart.map((line) => (
              <li key={line.variantId} className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{line.productName}</p>
                  <p className="text-xs text-slate-500">
                    {line.variantLabel} · {formatMoney(line.unitPrice)} each
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    className="h-9 w-9 rounded-lg bg-slate-100 text-lg font-bold text-slate-700"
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
                    className="h-9 w-9 rounded-lg bg-slate-100 text-lg font-bold text-slate-700 disabled:opacity-40"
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
          <div className="flex items-center justify-between border-t border-slate-200 pt-2">
            <span className="text-sm font-semibold text-slate-900">Total</span>
            <span className="font-bold tabular-nums text-slate-900">{formatMoney(cartTotal)}</span>
          </div>
        </div>
      )}

      {isPending && <p className="text-sm text-slate-500">Loading products…</p>}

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
                  <p className="truncate font-semibold text-slate-900">{product.name}</p>
                  <p className="truncate text-sm text-slate-500">{product.sku}</p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                  {formatMoney(priceFor(product, saleType))}
                </p>
              </div>
            </button>

            {openProduct?.id === product.id && (
              <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
                {product.variants.length === 0 && (
                  <p className="text-sm text-slate-500">This product has no variants yet.</p>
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
                      className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-left disabled:opacity-40"
                    >
                      <span className="text-sm font-medium text-slate-900">{variant.variantLabel}</span>
                      <span className="text-sm text-slate-500">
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
        <div className="card border-brand-300 bg-brand-50">
          <p className="text-xs font-medium text-brand-700">Selected</p>
          <p className="font-semibold text-slate-900">{selected.name}</p>
          <p className="text-sm text-slate-600">{selected.phone}</p>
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
                    selected?.id === customer.id ? 'border-brand-400' : 'hover:border-brand-300'
                  }`}
                >
                  <p className="truncate font-semibold text-slate-900">{customer.name}</p>
                  {customer.businessName && (
                    <p className="truncate text-sm text-slate-600">{customer.businessName}</p>
                  )}
                  <p className="truncate text-sm text-slate-500">{customer.phone}</p>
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
          <p className="font-semibold text-slate-900">New customer</p>
          <input className="field" placeholder="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <input className="field" type="tel" inputMode="tel" placeholder="Phone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <input className="field" placeholder="Shop (optional)" value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} />
          <input className="field" placeholder="City (optional)" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          {formError && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{formError}</p>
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
