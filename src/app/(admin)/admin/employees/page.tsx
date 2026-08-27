'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type Employee } from '@/lib/apiClient';
import { StatusBadge } from '@/components/status-badge';

export default function EmployeesPage() {
  const { data, isPending, error } = useQuery({
    queryKey: ['employees'],
    queryFn: () => apiFetch<{ employees: Employee[] }>('/api/employees')
  });

  const employees = data?.employees ?? [];
  const staff = employees.filter((e) => e.role === 'EMPLOYEE');

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-ink">Employees</h1>
          <p className="mt-1 text-sm text-muted">
            {isPending ? 'Loading…' : `${staff.length} ${staff.length === 1 ? 'account' : 'accounts'}`}
          </p>
        </div>
        <Link href="/admin/employees/new" className="btn-primary">
          Add
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error.message}
        </p>
      )}

      {!isPending && staff.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">
            No employees yet. Add one so they can start recording sales from their phone.
          </p>
        </div>
      )}

      <ul className="list-grid">
        {staff.map((employee) => (
          <li key={employee.id}>
            <Link
              href={`/admin/employees/${employee.id}`}
              className="card flex items-center justify-between gap-3 transition hover:border-accent"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{employee.name}</p>
                <p className="truncate text-sm text-muted">{employee.email}</p>
                {employee.phone && (
                  <p className="truncate text-sm text-faint">{employee.phone}</p>
                )}
              </div>
              <StatusBadge status={employee.status} />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
