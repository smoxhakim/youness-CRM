'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Sale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

export function SaleDetail({ saleId, backHref, backLabel }: {
  saleId: string;
  backHref: string;
  backLabel: string;
}) {
  const { data, isPending, error } = useQuery({
    queryKey: ['sales', saleId],
    queryFn: () => apiFetch<{ sale: Sale }>(`/api/sales/${saleId}`)
  });

  if (isPending) return <main className="mx-auto max-w-lg p-4 text-sm text-slate-500">Loading…</main>;

  const sale = data?.sale;
  if (!sale) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href={backHref} className="text-sm font-medium text-brand-600">← {backLabel}</Link>
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error?.message ?? 'Sale not found.'}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href={backHref} className="text-sm font-medium text-brand-600">← {backLabel}</Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            {sale.invoice?.invoiceNumber ?? 'Sale'}
          </h1>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
            sale.saleType === 'WHOLESALE' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
          }`}>
            {sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
          </span>
        </div>
        <p className="text-sm text-slate-500">{new Date(sale.createdAt).toLocaleString()}</p>
      </div>

      <section className="card space-y-1">
        <p className="text-xs font-medium text-slate-500">Customer</p>
        <p className="font-semibold text-slate-900">{sale.customer.name}</p>
        {sale.customer.businessName && <p className="text-sm text-slate-600">{sale.customer.businessName}</p>}
        <p className="text-sm text-slate-500">
          {sale.customer.phone}{sale.customer.city ? ` · ${sale.customer.city}` : ''}
        </p>
        <p className="pt-2 text-xs font-medium text-slate-500">Sold by</p>
        <p className="text-sm font-medium text-slate-900">{sale.employee.name}</p>
      </section>

      <section className="card space-y-3">
        <p className="text-xs font-medium text-slate-500">Items</p>
        <ul className="space-y-3">
          {sale.items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{item.productName}</p>
                <p className="text-slate-500">
                  {item.variantLabel} · {item.sku}
                </p>
                <p className="text-slate-500">
                  {item.quantity} × {formatMoney(item.unitPriceApplied)}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums text-slate-900">
                {formatMoney(item.lineTotal)}
              </p>
            </li>
          ))}
        </ul>

        <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
          <div className="flex justify-between text-slate-600">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(sale.subtotal)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-bold text-slate-900">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(sale.total)}</span>
          </div>
        </div>
      </section>

      {sale.invoice ? (
        <section className="card space-y-3">
          <div>
            <p className="text-xs font-medium text-slate-500">Invoice</p>
            <p className="font-semibold text-slate-900">{sale.invoice.invoiceNumber}</p>
          </div>
          <div className="flex gap-2">
            {/* Both go through the API, which checks the session before serving
                the file. The storage URL is never exposed to the browser. */}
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
        </section>
      ) : (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-600">
          This sale has no invoice.
        </p>
      )}
    </main>
  );
}
