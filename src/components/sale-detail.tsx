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

  if (isPending) return <main className="mx-auto max-w-lg p-4 text-sm text-muted">Loading…</main>;

  const sale = data?.sale;
  if (!sale) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href={backHref} className="text-sm font-medium text-accent-text">← {backLabel}</Link>
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error?.message ?? 'Sale not found.'}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href={backHref} className="text-sm font-medium text-accent-text">← {backLabel}</Link>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="text-xl font-bold tracking-tight text-ink">
            {sale.invoice?.invoiceNumber ?? 'Sale'}
          </h1>
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
            sale.saleType === 'WHOLESALE' ? 'bg-tint-ok text-accent-text' : 'bg-tint-mut text-muted'
          }`}>
            {sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
          </span>
        </div>
        <p className="text-sm text-muted">{new Date(sale.createdAt).toLocaleString()}</p>
      </div>

      <section className="card space-y-1">
        <p className="text-xs font-medium text-muted">Customer</p>
        <p className="font-semibold text-ink">{sale.customer.name}</p>
        {sale.customer.businessName && <p className="text-sm text-muted">{sale.customer.businessName}</p>}
        <p className="text-sm text-muted">
          {sale.customer.phone}{sale.customer.city ? ` · ${sale.customer.city}` : ''}
        </p>
        <p className="pt-2 text-xs font-medium text-muted">Sold by</p>
        <p className="text-sm font-medium text-ink">{sale.employee.name}</p>
      </section>

      <section className="card space-y-3">
        <p className="text-xs font-medium text-muted">Items</p>
        <ul className="space-y-3">
          {sale.items.map((item) => (
            <li key={item.id} className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-ink">{item.productName}</p>
                <p className="text-muted">
                  {item.variantLabel} · {item.sku}
                </p>
                <p className="text-muted">
                  {item.quantity} × {formatMoney(item.unitPriceApplied)}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums text-ink">
                {formatMoney(item.lineTotal)}
              </p>
            </li>
          ))}
        </ul>

        <div className="space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between text-muted">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatMoney(sale.subtotal)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-1 text-base font-bold text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(sale.total)}</span>
          </div>
        </div>
      </section>

      {sale.invoice ? (
        <section className="card space-y-3">
          <div>
            <p className="text-xs font-medium text-muted">Invoice</p>
            <p className="font-semibold text-ink">{sale.invoice.invoiceNumber}</p>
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
        <p className="rounded bg-panel-2 px-4 py-3 text-sm text-muted">
          This sale has no invoice.
        </p>
      )}
    </main>
  );
}
