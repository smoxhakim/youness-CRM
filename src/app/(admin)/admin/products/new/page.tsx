'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiClientError, type Product } from '@/lib/apiClient';
import { createProductSchema } from '@/lib/schemas/product';
import { ImageField } from '@/components/image-field';
import { ScanButton } from '@/components/scan-button';

export default function NewProductPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: '',
    description: '',
    imageUrl: '',
    unitPrice: '',
    wholesalePrice: '',
    costPrice: '',
    barcode: '',
    minStockLevel: '0'
  });
  const [formError, setFormError] = useState<string | null>(null);

  // "Create product" after scanning an unknown code arrives with ?barcode=.
  // Read once on mount rather than via useSearchParams, which would force a
  // Suspense boundary around the whole page.
  useEffect(() => {
    const barcode = new URLSearchParams(window.location.search).get('barcode')?.trim();
    if (barcode) setForm((f) => ({ ...f, barcode }));
  }, []);

  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ product: Product }>('/api/products', {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    onSuccess: async ({ product }) => {
      await queryClient.invalidateQueries({ queryKey: ['products'] });
      // Straight to the detail page: a product is not sellable until it has
      // variants, and that is where they are added.
      router.push(`/admin/products/${product.id}`);
    }
  });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const errorMessage =
    formError ?? (mutation.error instanceof ApiClientError ? mutation.error.message : null);

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/products" className="text-sm font-medium text-accent-text">
          ← Products
        </Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-ink">New product</h1>
        <p className="mt-1 text-sm text-muted">
          Add sizes and colours as variants on the next screen.
        </p>
      </div>

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setFormError(null);
          const parsed = createProductSchema.safeParse(form);
          if (!parsed.success) {
            setFormError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
            return;
          }
          mutation.mutate(parsed.data);
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-sm font-medium text-ink">Name</label>
          <input id="name" className="field" value={form.name} onChange={set('name')} required />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="sku" className="block text-sm font-medium text-ink">SKU</label>
            <input id="sku" className="field" value={form.sku} onChange={set('sku')} required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="category" className="block text-sm font-medium text-ink">Category</label>
            <input id="category" className="field" value={form.category} onChange={set('category')} required />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="costPrice" className="block text-sm font-medium text-ink">Cost price</label>
            <input id="costPrice" inputMode="decimal" className="field" placeholder="0.00" value={form.costPrice} onChange={set('costPrice')} required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="unitPrice" className="block text-sm font-medium text-ink">Unit price</label>
            <input id="unitPrice" inputMode="decimal" className="field" placeholder="0.00" value={form.unitPrice} onChange={set('unitPrice')} required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="wholesalePrice" className="block text-sm font-medium text-ink">Wholesale price</label>
            <input id="wholesalePrice" inputMode="decimal" className="field" placeholder="0.00" value={form.wholesalePrice} onChange={set('wholesalePrice')} required />
          </div>
        </div>
        <p className="-mt-2 text-xs text-faint">Cost price is only visible to admins.</p>

        <div className="space-y-1.5">
          <label htmlFor="barcode" className="block text-sm font-medium text-ink">
            Barcode <span className="font-normal text-faint">(optional)</span>
          </label>
          <div className="flex gap-2">
            <input id="barcode" className="field flex-1" autoComplete="off" value={form.barcode} onChange={set('barcode')} />
            <ScanButton
              aria-label="Scan barcode"
              title="Scan product barcode"
              className="shrink-0"
              onCode={(code) => setForm((f) => ({ ...f, barcode: code }))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="minStockLevel" className="block text-sm font-medium text-ink">
            Low-stock threshold
          </label>
          <input id="minStockLevel" inputMode="numeric" className="field" value={form.minStockLevel} onChange={set('minStockLevel')} />
          <p className="text-xs text-faint">
            A variant at or below this count is flagged as low stock.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="description" className="block text-sm font-medium text-ink">
            Description <span className="font-normal text-faint">(optional)</span>
          </label>
          <textarea id="description" rows={3} className="field py-2" value={form.description} onChange={set('description')} />
        </div>

        <ImageField
          value={form.imageUrl}
          onChange={(url) => setForm((f) => ({ ...f, imageUrl: url }))}
          onError={setFormError}
        />

        {errorMessage && (
          <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
            {errorMessage}
          </p>
        )}

        <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
          {mutation.isPending ? 'Creating…' : 'Create product'}
        </button>
      </form>
    </main>
  );
}
