'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Employee, type Sale } from '@/lib/apiClient';
import { formatMoney } from '@/lib/money';
import { SaleList } from '@/components/sale-list';

export default function AdminSalesPage() {
  const [employeeId, setEmployeeId] = useState('');
  const [saleType, setSaleType] = useState('');

  const { data: employeeData } = useQuery({
    queryKey: ['employees'],
    queryFn: () => apiFetch<{ employees: Employee[] }>('/api/employees')
  });

  const { data, isPending, error } = useQuery({
    queryKey: ['sales', 'all', employeeId, saleType],
    queryFn: () =>
      apiFetch<{ sales: Sale[]; summary: { count: number; total: string } }>(
        `/api/sales?${new URLSearchParams({
          ...(employeeId ? { employeeId } : {}),
          ...(saleType ? { saleType } : {})
        })}`
      )
  });

  const sales = data?.sales ?? [];

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-bold tracking-tight text-ink">Sales</h1>

      {data && (
        <div className="grid grid-cols-2 gap-3">
          <div className="card">
            <p className="text-xs font-medium text-muted">Sales</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">{data.summary.count}</p>
          </div>
          <div className="card">
            <p className="text-xs font-medium text-muted">Revenue</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-ink">
              {formatMoney(data.summary.total)}
            </p>
          </div>
        </div>
      )}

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
      </div>

      {isPending && <p className="text-sm text-muted">Loading…</p>}
      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">{error.message}</p>
      )}
      {!isPending && sales.length === 0 && !error && (
        <div className="card text-center"><p className="text-sm text-muted">No sales match these filters.</p></div>
      )}

      <SaleList sales={sales} hrefBase="/admin/sales" showEmployee grid />
    </main>
  );
}
