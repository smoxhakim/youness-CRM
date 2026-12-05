'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Product, type Variant } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { updateProductSchema } from '@/lib/schemas/product';
import { StockBadge } from '@/components/stock-badge';
import { ImageField } from '@/components/image-field';
import { ScanButton } from '@/components/scan-button';

type StockAction = { variant: Variant; mode: 'add' | 'adjust' } | null;

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    name: '', sku: '', category: '', description: '', imageUrl: '',
    unitPrice: '', wholesalePrice: '', costPrice: '', barcode: '', minStockLevel: '0'
  });
  const [newVariant, setNewVariant] = useState({ variantLabel: '', initialStock: '0' });
  const [stockAction, setStockAction] = useState<StockAction>(null);
  const [stockInput, setStockInput] = useState({ quantity: '', reason: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const productQuery = useQuery({
    queryKey: ['products', id],
    queryFn: () => apiFetch<{ product: Product }>(`/api/products/${id}`)
  });
  const product = productQuery.data?.product;

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name,
        sku: product.sku,
        category: product.category,
        description: product.description ?? '',
        imageUrl: product.imageUrl ?? '',
        unitPrice: product.unitPrice,
        wholesalePrice: product.wholesalePrice,
        costPrice: product.costPrice ?? '',
        barcode: product.barcode ?? '',
        minStockLevel: String(product.minStockLevel)
      });
    }
  }, [product]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['products', id] }),
      queryClient.invalidateQueries({ queryKey: ['products'] }),
      queryClient.invalidateQueries({ queryKey: ['inventory'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] })
    ]);
  }

  const updateMutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ product: Product }>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: async () => { setNotice('Product saved.'); await refresh(); }
  });

  const archiveMutation = useMutation({
    mutationFn: () => apiFetch<{ product: Product }>(`/api/products/${id}`, { method: 'DELETE' }),
    onSuccess: async () => { setNotice('Product archived. It no longer appears in sales.'); await refresh(); }
  });

  const unarchiveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ product: Product }>(`/api/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'ACTIVE' })
      }),
    onSuccess: async () => { setNotice('Product restored.'); await refresh(); }
  });

  const addVariantMutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ product: Product }>(`/api/products/${id}/variants`, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: async () => {
      setNotice('Variant added.');
      setNewVariant({ variantLabel: '', initialStock: '0' });
      await refresh();
    }
  });

  const deleteVariantMutation = useMutation({
    mutationFn: (variantId: string) =>
      apiFetch<{ product: Product }>(`/api/products/${id}/variants/${variantId}`, { method: 'DELETE' }),
    onSuccess: async () => { setNotice('Variant removed.'); await refresh(); }
  });

  const stockMutation = useMutation({
    mutationFn: ({ variantId, mode, quantity, reason }: { variantId: string; mode: 'add' | 'adjust'; quantity: number; reason: string }) =>
      apiFetch(`/api/inventory/${variantId}/${mode === 'add' ? 'add-stock' : 'adjust'}`, {
        method: 'POST',
        body: JSON.stringify(mode === 'add' ? { quantity, reason } : { quantityChange: quantity, reason })
      }),
    onSuccess: async () => {
      setNotice('Stock updated.');
      setStockAction(null);
      setStockInput({ quantity: '', reason: '' });
      await refresh();
    }
  });

  const activeError =
    formError ??
    productQuery.error?.message ??
    updateMutation.error?.message ??
    archiveMutation.error?.message ??
    addVariantMutation.error?.message ??
    deleteVariantMutation.error?.message ??
    stockMutation.error?.message ??
    null;

  if (productQuery.isPending) {
    return <main className="mx-auto max-w-lg p-4 text-sm text-muted">Loading…</main>;
  }

  if (!product) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href="/admin/products" className="text-sm font-medium text-accent-text">← Products</Link>
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {productQuery.error?.message ?? 'Product not found.'}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/products" className="text-sm font-medium text-accent-text">← Products</Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-ink">{product.name}</h1>
          {product.status === 'ARCHIVED' && (
            <span className="shrink-0 rounded-full bg-panel-2 px-2 py-0.5 text-xs font-semibold text-muted">
              Archived
            </span>
          )}
        </div>
        <p className="text-sm text-muted">
          {product.sku}{product.barcode ? ` · ${product.barcode}` : ''} · {product.totalStock} units in stock
        </p>
      </div>

      {notice && <p className="rounded bg-tint-ok px-4 py-3 text-sm font-medium text-accent-text">{notice}</p>}
      {activeError && <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{activeError}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold text-ink">Variants</h2>
        {product.variants.length === 0 && (
          <p className="text-sm text-muted">
            No variants yet. A product needs at least one before it can be sold.
          </p>
        )}

        <ul className="space-y-2">
          {product.variants.map((variant) => (
            <li key={variant.id} className="rounded border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{variant.variantLabel}</p>
                  <p className="text-sm text-muted">{variant.currentStock} units</p>
                </div>
                <StockBadge status={variant.status} />
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="touch-target rounded bg-panel-2 px-3 text-sm font-medium text-ink"
                  onClick={() => { setNotice(null); setFormError(null); setStockAction({ variant, mode: 'add' }); setStockInput({ quantity: '', reason: '' }); }}>
                  Add stock
                </button>
                <button type="button" className="touch-target rounded bg-panel-2 px-3 text-sm font-medium text-ink"
                  onClick={() => { setNotice(null); setFormError(null); setStockAction({ variant, mode: 'adjust' }); setStockInput({ quantity: '', reason: '' }); }}>
                  Adjust
                </button>
                <button type="button" disabled={deleteVariantMutation.isPending}
                  className="touch-target rounded px-3 text-sm font-medium text-danger-text"
                  onClick={() => { setNotice(null); setFormError(null); deleteVariantMutation.mutate(variant.id); }}>
                  Delete
                </button>
              </div>

              {stockAction?.variant.id === variant.id && (
                <form
                  className="mt-3 space-y-2 border-t border-line pt-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setFormError(null);
                    const qty = Number(stockInput.quantity);
                    if (!Number.isInteger(qty) || qty === 0) {
                      setFormError('Enter a whole number that is not zero.');
                      return;
                    }
                    if (stockAction.mode === 'add' && qty < 0) {
                      setFormError('Use Adjust to remove stock.');
                      return;
                    }
                    if (stockAction.mode === 'adjust' && stockInput.reason.trim().length < 2) {
                      setFormError('A reason is required for adjustments.');
                      return;
                    }
                    stockMutation.mutate({ variantId: variant.id, mode: stockAction.mode, quantity: qty, reason: stockInput.reason.trim() });
                  }}
                >
                  <p className="text-sm font-medium text-ink">
                    {stockAction.mode === 'add' ? 'Add stock' : 'Adjust stock (use a negative number to remove)'}
                  </p>
                  <input inputMode="numeric" className="field" placeholder={stockAction.mode === 'add' ? '100' : '-5'}
                    value={stockInput.quantity} onChange={(e) => setStockInput((s) => ({ ...s, quantity: e.target.value }))} />
                  <input className="field" placeholder={stockAction.mode === 'add' ? 'Reason (optional)' : 'Reason, e.g. damaged'}
                    value={stockInput.reason} onChange={(e) => setStockInput((s) => ({ ...s, reason: e.target.value }))} />
                  <div className="flex gap-2">
                    <button type="submit" disabled={stockMutation.isPending} className="btn-primary flex-1">
                      {stockMutation.isPending ? 'Saving…' : 'Confirm'}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setStockAction(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>

        <form
          className="space-y-2 border-t border-line pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            setNotice(null);
            setFormError(null);
            if (!newVariant.variantLabel.trim()) { setFormError('Variant label is required.'); return; }
            addVariantMutation.mutate({
              variantLabel: newVariant.variantLabel.trim(),
              initialStock: Number(newVariant.initialStock) || 0
            });
          }}
        >
          <p className="text-sm font-medium text-ink">Add a variant</p>
          <input className="field" placeholder='e.g. "Black / XL"' value={newVariant.variantLabel}
            onChange={(e) => setNewVariant((v) => ({ ...v, variantLabel: e.target.value }))} />
          <input inputMode="numeric" className="field" placeholder="Opening stock" value={newVariant.initialStock}
            onChange={(e) => setNewVariant((v) => ({ ...v, initialStock: e.target.value }))} />
          <button type="submit" disabled={addVariantMutation.isPending} className="btn-secondary w-full">
            {addVariantMutation.isPending ? 'Adding…' : 'Add variant'}
          </button>
        </form>
      </section>

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setNotice(null);
          setFormError(null);
          // Products created before cost tracking have no cost yet; leaving the
          // field empty keeps it that way instead of failing validation.
          const { costPrice, ...rest } = form;
          if (!costPrice.trim() && product.costPrice) { setFormError('Cost price is required.'); return; }
          const parsed = updateProductSchema.safeParse(costPrice.trim() ? form : rest);
          if (!parsed.success) { setFormError(parsed.error.issues[0]?.message ?? 'Check the form.'); return; }
          updateMutation.mutate(parsed.data);
        }}
      >
        <h2 className="font-semibold text-ink">Details</h2>

        <div className="space-y-1.5">
          <label htmlFor="p-name" className="block text-sm font-medium text-ink">Name</label>
          <input id="p-name" className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="p-sku" className="block text-sm font-medium text-ink">SKU</label>
            <input id="p-sku" className="field" value={form.sku} onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="p-cat" className="block text-sm font-medium text-ink">Category</label>
            <input id="p-cat" className="field" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="p-cost" className="block text-sm font-medium text-ink">
              Cost <span className="font-normal text-faint">({product.costPrice ? formatMoney(product.costPrice) : 'not set'})</span>
            </label>
            <input id="p-cost" inputMode="decimal" className="field" value={form.costPrice} onChange={(e) => setForm((f) => ({ ...f, costPrice: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="p-unit" className="block text-sm font-medium text-ink">
              Unit price <span className="font-normal text-faint">({formatMoney(product.unitPrice)})</span>
            </label>
            <input id="p-unit" inputMode="decimal" className="field" value={form.unitPrice} onChange={(e) => setForm((f) => ({ ...f, unitPrice: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="p-whole" className="block text-sm font-medium text-ink">
              Wholesale <span className="font-normal text-faint">({formatMoney(product.wholesalePrice)})</span>
            </label>
            <input id="p-whole" inputMode="decimal" className="field" value={form.wholesalePrice} onChange={(e) => setForm((f) => ({ ...f, wholesalePrice: e.target.value }))} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="p-barcode" className="block text-sm font-medium text-ink">
            Barcode <span className="font-normal text-faint">(optional)</span>
          </label>
          <div className="flex gap-2">
            <input id="p-barcode" className="field flex-1" autoComplete="off" value={form.barcode} onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))} />
            <ScanButton
              aria-label="Scan barcode"
              title="Scan product barcode"
              className="shrink-0"
              onCode={(code) => setForm((f) => ({ ...f, barcode: code }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="p-min" className="block text-sm font-medium text-ink">Low-stock threshold</label>
          <input id="p-min" inputMode="numeric" className="field" value={form.minStockLevel} onChange={(e) => setForm((f) => ({ ...f, minStockLevel: e.target.value }))} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="p-desc" className="block text-sm font-medium text-ink">Description</label>
          <textarea id="p-desc" rows={3} className="field py-2" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        </div>

        <ImageField value={form.imageUrl} onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))} onError={setFormError} />

        <button type="submit" disabled={updateMutation.isPending} className="btn-primary w-full">
          {updateMutation.isPending ? 'Saving…' : 'Save product'}
        </button>
      </form>

      <section className="card space-y-3">
        <h2 className="font-semibold text-ink">
          {product.status === 'ACTIVE' ? 'Archive product' : 'Restore product'}
        </h2>
        <p className="text-sm text-muted">
          {product.status === 'ACTIVE'
            ? 'Archiving hides it from sales without deleting anything. Past invoices and stock history stay intact.'
            : 'Restoring makes it sellable again.'}
        </p>
        <button
          type="button"
          disabled={archiveMutation.isPending || unarchiveMutation.isPending}
          onClick={() => {
            setNotice(null);
            setFormError(null);
            if (product.status === 'ACTIVE') archiveMutation.mutate();
            else unarchiveMutation.mutate();
          }}
          className={
            product.status === 'ACTIVE'
              ? 'touch-target w-full rounded border border-danger-text bg-tint-out px-5 font-semibold text-danger-text transition hover:bg-tint-out'
              : 'btn-primary w-full'
          }
        >
          {product.status === 'ACTIVE' ? 'Archive product' : 'Restore product'}
        </button>
      </section>
    </main>
  );
}
