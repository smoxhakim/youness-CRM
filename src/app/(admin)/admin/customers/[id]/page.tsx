'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Customer, type CustomerSale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { updateCustomerSchema } from '@/lib/schemas/customer';

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({ name: '', phone: '', businessName: '', city: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['customers', id],
    queryFn: () => apiFetch<{ customer: Customer; sales: CustomerSale[] }>(`/api/customers/${id}`)
  });

  const customer = query.data?.customer;
  const sales = query.data?.sales ?? [];

  useEffect(() => {
    if (customer) {
      setForm({
        name: customer.name,
        phone: customer.phone,
        businessName: customer.businessName ?? '',
        city: customer.city ?? ''
      });
    }
  }, [customer]);

  const updateMutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ customer: Customer }>(`/api/customers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: async () => {
      setNotice('Customer saved.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customers', id] }),
        queryClient.invalidateQueries({ queryKey: ['customers'] })
      ]);
    }
  });

  const activeError = formError ?? query.error?.message ?? updateMutation.error?.message ?? null;

  if (query.isPending) {
    return <main className="mx-auto max-w-lg p-4 text-sm text-slate-500">Loading…</main>;
  }

  if (!customer) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href="/admin/customers" className="text-sm font-medium text-brand-600">← Customers</Link>
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {query.error?.message ?? 'Customer not found.'}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/customers" className="text-sm font-medium text-brand-600">← Customers</Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">{customer.name}</h1>
        {customer.businessName && <p className="text-sm text-slate-600">{customer.businessName}</p>}
      </div>

      <section className="grid grid-cols-2 gap-3">
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Total purchases</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {formatMoney(customer.totalPurchases)}
          </p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Last purchase</p>
          <p className="mt-1 text-sm font-semibold text-slate-900">
            {customer.lastPurchaseAt ? new Date(customer.lastPurchaseAt).toLocaleDateString() : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-400">{sales.length} orders</p>
        </div>
      </section>

      {notice && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{notice}</p>}
      {activeError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{activeError}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold text-slate-900">Purchase history</h2>
        {sales.length === 0 ? (
          <p className="text-sm text-slate-500">
            No purchases yet. Sales appear here once the New Sale flow ships in Milestone 5.
          </p>
        ) : (
          <ul className="space-y-2">
            {sales.map((sale) => (
              <li key={sale.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">
                      {sale.invoiceNumber ?? 'Sale'}
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                        {sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
                      </span>
                    </p>
                    <p className="text-sm text-slate-500">
                      {sale.itemCount} {sale.itemCount === 1 ? 'item' : 'items'} · sold by {sale.employeeName}
                    </p>
                    <p className="text-xs text-slate-400">{new Date(sale.createdAt).toLocaleString()}</p>
                  </div>
                  <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                    {formatMoney(sale.total)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setNotice(null);
          setFormError(null);
          const parsed = updateCustomerSchema.safeParse(form);
          if (!parsed.success) {
            setFormError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
            return;
          }
          updateMutation.mutate(parsed.data);
        }}
      >
        <h2 className="font-semibold text-slate-900">Details</h2>

        <div className="space-y-1.5">
          <label htmlFor="c-name" className="block text-sm font-medium text-slate-700">Name</label>
          <input id="c-name" className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="c-phone" className="block text-sm font-medium text-slate-700">Phone</label>
          <input id="c-phone" type="tel" className="field" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="c-business" className="block text-sm font-medium text-slate-700">Shop / business</label>
          <input id="c-business" className="field" value={form.businessName} onChange={(e) => setForm((f) => ({ ...f, businessName: e.target.value }))} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="c-city" className="block text-sm font-medium text-slate-700">City</label>
          <input id="c-city" className="field" value={form.city} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
        </div>

        <button type="submit" disabled={updateMutation.isPending} className="btn-primary w-full">
          {updateMutation.isPending ? 'Saving…' : 'Save customer'}
        </button>
      </form>
    </main>
  );
}
