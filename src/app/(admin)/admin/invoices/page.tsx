'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Employee, type Sale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

export default function InvoicesPage() {
  const [q, setQ] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [saleType, setSaleType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const { data: employeeData } = useQuery({
    queryKey: ['employees'],
    queryFn: () => apiFetch<{ employees: Employee[] }>('/api/employees')
  });

  const { data, isPending, error } = useQuery({
    queryKey: ['invoices', q, employeeId, saleType, from, to],
    queryFn: () =>
      apiFetch<{ sales: Sale[]; summary: { count: number; total: string } }>(
        `/api/sales?${new URLSearchParams({
          hasInvoice: 'true',
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(employeeId ? { employeeId } : {}),
          ...(saleType ? { saleType } : {}),
          ...(from ? { from } : {}),
          // Include the whole end day, not just its first instant.
          ...(to ? { to: `${to}T23:59:59` } : {})
        })}`
      )
  });

  const sales = data?.sales ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Invoices</h1>
        <p className="mt-1 text-sm text-muted">
          {isPending ? 'Loading…' : `${data?.summary.count ?? 0} invoices · ${formatMoney(data?.summary.total ?? '0.00')}`}
        </p>
      </div>

      <input
        type="search"
        className="field-search"
        placeholder="Search invoice number, customer or shop"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="grid grid-cols-2 gap-3">
        <select className="field" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">All employees</option>
          {(employeeData?.employees ?? []).map((employee) => (
            <option key={employee.id} value={employee.id}>{employee.name}</option>
          ))}
        </select>
        <select className="field" value={saleType} onChange={(e) => setSaleType(e.target.value)}>
          <option value="">All types</option>
          <option value="UNIT">Unit</option>
          <option value="WHOLESALE">Wholesale</option>
        </select>
        <label className="space-y-1 text-xs font-medium text-muted">
          From
          <input type="date" className="field" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">
          To
          <input type="date" className="field" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}
      {!isPending && sales.length === 0 && !error && (
        <div className="card text-center"><p className="text-sm text-muted">No invoices match these filters.</p></div>
      )}

      <ul className="list-grid">
        {sales.map((sale) => (
          <li key={sale.id} className="card space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">
                  {sale.invoice?.invoiceNumber}
                </p>
                <p className="truncate text-sm text-muted">{sale.customer.name}</p>
                <p className="truncate text-sm text-muted">
                  {sale.employee.name} · {new Date(sale.createdAt).toLocaleDateString()}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-bold tabular-nums text-ink">{formatMoney(sale.total)}</p>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                  sale.saleType === 'WHOLESALE' ? 'bg-tint-ok text-accent-text' : 'bg-tint-mut text-muted'
                }`}>
                  {sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <Link href={`/admin/sales/${sale.id}`} className="btn-secondary flex-1">Details</Link>
              <a
                href={`/api/invoices/${sale.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary flex-1"
              >
                View
              </a>
              <a href={`/api/invoices/${sale.id}/pdf?download=1`} className="btn-primary flex-1">
                Download
              </a>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
