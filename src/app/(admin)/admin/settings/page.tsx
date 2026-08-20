'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type BusinessSettings } from '@/lib/apiClient';
import { updateSettingsSchema } from '@/lib/schemas/settings';
import { ImageField } from '@/components/image-field';

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    businessName: '', logoUrl: '', address: '', phone: '', email: '', taxInfo: '', invoiceNumberPrefix: ''
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['settings'],
    queryFn: () => apiFetch<{ settings: BusinessSettings }>('/api/settings')
  });
  const settings = query.data?.settings;

  useEffect(() => {
    if (settings) {
      setForm({
        businessName: settings.businessName,
        logoUrl: settings.logoUrl ?? '',
        address: settings.address ?? '',
        phone: settings.phone ?? '',
        email: settings.email ?? '',
        taxInfo: settings.taxInfo ?? '',
        invoiceNumberPrefix: settings.invoiceNumberPrefix
      });
    }
  }, [settings]);

  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ settings: BusinessSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: async () => {
      setNotice('Settings saved. New invoices will use these details.');
      await queryClient.invalidateQueries({ queryKey: ['settings'] });
    }
  });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const activeError = formError ?? query.error?.message ?? mutation.error?.message ?? null;

  if (query.isPending) return <main className="mx-auto max-w-lg p-4 text-sm text-slate-500">Loading…</main>;

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Business settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          These details appear on every invoice you issue.
        </p>
      </div>

      {notice && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-700">{notice}</p>}
      {activeError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{activeError}</p>}

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setNotice(null);
          setFormError(null);
          const parsed = updateSettingsSchema.safeParse(form);
          if (!parsed.success) {
            setFormError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
            return;
          }
          mutation.mutate(parsed.data);
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor="businessName" className="block text-sm font-medium text-slate-700">Business name</label>
          <input id="businessName" className="field" value={form.businessName} onChange={set('businessName')} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="address" className="block text-sm font-medium text-slate-700">Address</label>
          <textarea id="address" rows={2} className="field py-2" value={form.address} onChange={set('address')} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="phone" className="block text-sm font-medium text-slate-700">Phone</label>
            <input id="phone" type="tel" className="field" value={form.phone} onChange={set('phone')} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
            <input id="email" type="email" autoCapitalize="none" className="field" value={form.email} onChange={set('email')} />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="taxInfo" className="block text-sm font-medium text-slate-700">
            Tax / registration <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input id="taxInfo" className="field" placeholder="ICE / RC / IF" value={form.taxInfo} onChange={set('taxInfo')} />
        </div>

        <ImageField
          value={form.logoUrl}
          onChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
          onError={setFormError}
          label="Logo"
        />

        <div className="space-y-1.5">
          <label htmlFor="invoiceNumberPrefix" className="block text-sm font-medium text-slate-700">
            Invoice prefix
          </label>
          <input id="invoiceNumberPrefix" className="field" value={form.invoiceNumberPrefix} onChange={set('invoiceNumberPrefix')} />
          <p className="text-xs text-slate-400">
            Next invoice will be{' '}
            <span className="font-semibold text-slate-600">
              {(form.invoiceNumberPrefix || 'INV')}-{new Date().getFullYear()}-
              {String(settings?.nextInvoiceSeq ?? 1).padStart(4, '0')}
            </span>
            . The counter is managed automatically and cannot be edited.
          </p>
        </div>

        <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
          {mutation.isPending ? 'Saving…' : 'Save settings'}
        </button>
      </form>
    </main>
  );
}
