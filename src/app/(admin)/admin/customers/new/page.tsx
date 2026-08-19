'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Customer } from '@/lib/apiClient';
import { createCustomerSchema } from '@/lib/schemas/customer';

export default function NewCustomerPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({ name: '', phone: '', businessName: '', city: '' });
  const [formError, setFormError] = useState<string | null>(null);

  // There is no unique constraint on phone, because the same shop may legitimately
  // be reachable on a number already in use. Instead of blocking, surface likely
  // matches so the user picks the existing record rather than creating a twin.
  const digits = form.phone.replace(/\D/g, '');
  const { data: possibleMatches } = useQuery({
    queryKey: ['customers', 'duplicate-check', digits],
    queryFn: () => apiFetch<{ customers: Customer[] }>(`/api/customers?q=${encodeURIComponent(form.phone.trim())}`),
    enabled: digits.length >= 6
  });
  const duplicates = possibleMatches?.customers ?? [];

  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ customer: Customer }>('/api/customers', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: async ({ customer }) => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      router.push(`/admin/customers/${customer.id}`);
    }
  });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const errorMessage = formError ?? mutation.error?.message ?? null;

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/customers" className="text-sm font-medium text-brand-600">← Customers</Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">New customer</h1>
      </div>

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setFormError(null);
          const parsed = createCustomerSchema.safeParse(form);
          if (!parsed.success) {
            setFormError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
            return;
          }
          mutation.mutate(parsed.data);
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-sm font-medium text-slate-700">Name</label>
          <input id="name" className="field" value={form.name} onChange={set('name')} required />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700">Phone</label>
          <input id="phone" type="tel" inputMode="tel" className="field" value={form.phone} onChange={set('phone')} required />
        </div>

        {duplicates.length > 0 && (
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-medium">
              {duplicates.length === 1 ? 'A customer already matches this number:' : 'Customers already match this number:'}
            </p>
            <ul className="mt-1 space-y-1">
              {duplicates.slice(0, 3).map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/customers/${c.id}`} className="font-semibold underline">
                    {c.name}
                  </Link>
                  {c.businessName ? ` — ${c.businessName}` : ''} · {c.phone}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="businessName" className="block text-sm font-medium text-slate-700">
            Shop / business <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="businessName" className="field" value={form.businessName} onChange={set('businessName')} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="city" className="block text-sm font-medium text-slate-700">
            City <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="city" className="field" value={form.city} onChange={set('city')} />
        </div>

        {errorMessage && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{errorMessage}</p>
        )}

        <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
          {mutation.isPending ? 'Creating…' : 'Create customer'}
        </button>
      </form>
    </main>
  );
}
