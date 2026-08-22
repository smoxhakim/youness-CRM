'use client';

import Link from 'next/link';
import type { Sale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';

export function SaleList({ sales, hrefBase, showEmployee, grid }: {
  sales: Sale[];
  hrefBase: string;
  showEmployee?: boolean;
  /** Two columns on desktop. Admin only: the employee view is a narrow phone column. */
  grid?: boolean;
}) {
  return (
    <ul className={grid ? 'list-grid' : 'space-y-2'}>
      {sales.map((sale) => (
        <li key={sale.id}>
          <Link href={`${hrefBase}/${sale.id}`} className="card block transition hover:border-brand-300">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900">{sale.customer.name}</p>
                <p className="truncate text-sm text-slate-500">
                  {sale.unitCount} {sale.unitCount === 1 ? 'unit' : 'units'} ·{' '}
                  {sale.itemCount} {sale.itemCount === 1 ? 'line' : 'lines'}
                  {showEmployee ? ` · ${sale.employee.name}` : ''}
                </p>
                <p className="text-xs text-slate-400">{new Date(sale.createdAt).toLocaleString()}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-bold tabular-nums text-slate-900">{formatMoney(sale.total)}</p>
                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                  sale.saleType === 'WHOLESALE' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'
                }`}>
                  {sale.saleType === 'WHOLESALE' ? 'Wholesale' : 'Unit'}
                </span>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
