'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Customer } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

export default function CustomersPage() {
  const [q, setQ] = useState('');

  const { data, isPending, error } = useQuery({
    queryKey: ['customers', q],
    queryFn: () =>
      apiFetch<{ customers: Customer[] }>(`/api/customers${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  });

  const customers = data?.customers ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Customers</h1>
          <p className="mt-1 text-sm text-muted">
            {isPending ? 'Loading…' : `${customers.length} ${customers.length === 1 ? 'customer' : 'customers'}`}
          </p>
        </div>
        <Link href="/admin/customers/new" className="btn-primary">Add</Link>
      </div>

      <input
        type="search"
        className="field-search"
        placeholder="Search name, phone, shop or city"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}

      {!isPending && customers.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">
            {q ? 'No customers match that search.' : 'No customers yet. Add one, or create one during a sale.'}
          </p>
        </div>
      )}

      <ul className="list-grid">
        {customers.map((customer) => (
          <li key={customer.id}>
            <Link href={`/admin/customers/${customer.id}`} className="card flex items-start justify-between gap-3 transition hover:border-accent">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{customer.name}</p>
                {customer.businessName && (
                  <p className="truncate text-sm text-muted">{customer.businessName}</p>
                )}
                <p className="truncate text-sm text-muted">
                  {customer.phone}{customer.city ? ` · ${customer.city}` : ''}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums text-ink">
                  {formatMoney(customer.totalPurchases)}
                </p>
                <p className="text-xs text-faint">
                  {customer.lastPurchaseAt
                    ? new Date(customer.lastPurchaseAt).toLocaleDateString()
                    : 'No purchases yet'}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
