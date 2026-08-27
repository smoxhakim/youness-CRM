'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type ActivityEntry, type Employee } from '@/lib/apiClient';

const MODULES = ['all', 'sales', 'inventory', 'products', 'customers', 'employees', 'settings', 'auth'];

/** Colour by module rather than action: there are far fewer, so the feed stays scannable. */
const MODULE_STYLE: Record<string, string> = {
  sales: 'bg-tint-mut text-muted',
  inventory: 'bg-tint-low text-amber-text',
  products: 'bg-tint-ok text-accent-text',
  customers: 'bg-tint-ok text-accent-text',
  employees: 'bg-tint-out text-danger-text',
  settings: 'bg-panel-2 text-ink',
  auth: 'bg-panel-2 text-muted'
};

function relativeTime(iso: string) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default function ActivityPage() {
  const [moduleName, setModuleName] = useState('all');
  const [userId, setUserId] = useState('');
  const [page, setPage] = useState(1);

  const { data: employeeData } = useQuery({
    queryKey: ['employees'],
    queryFn: () => apiFetch<{ employees: Employee[] }>('/api/employees')
  });

  const { data, isPending, error } = useQuery({
    queryKey: ['activity', moduleName, userId, page],
    queryFn: () =>
      apiFetch<{
        entries: ActivityEntry[];
        page: number;
        total: number;
        hasMore: boolean;
      }>(
        `/api/activity-log?${new URLSearchParams({
          page: String(page),
          ...(moduleName !== 'all' ? { module: moduleName } : {}),
          ...(userId ? { userId } : {})
        })}`
      )
  });

  const entries = data?.entries ?? [];

  function changeFilter(next: () => void) {
    // A filter change with page 3 still applied would look like an empty log.
    setPage(1);
    next();
  }

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-ink">Activity log</h1>
        <p className="mt-1 text-sm text-muted">
          {isPending ? 'Loading…' : `${data?.total ?? 0} recorded actions. Append-only.`}
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {MODULES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => changeFilter(() => setModuleName(m))}
            className={`touch-target shrink-0 whitespace-nowrap rounded px-4 text-sm font-medium transition ${
              moduleName === m ? 'bg-accent text-white' : 'bg-panel-2 text-ink'
            }`}
          >
            {m === 'all' ? 'All' : m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>

      <select
        className="field-search"
        value={userId}
        onChange={(e) => changeFilter(() => setUserId(e.target.value))}
      >
        <option value="">Everyone</option>
        {(employeeData?.employees ?? []).map((employee) => (
          <option key={employee.id} value={employee.id}>{employee.name}</option>
        ))}
      </select>

      {error && (
        <p role="alert" className="rounded bg-tint-out px-4 py-3 text-sm font-medium text-danger-text">
          {error.message}
        </p>
      )}
      {!isPending && entries.length === 0 && !error && (
        <div className="card text-center">
          <p className="text-sm text-muted">Nothing recorded for these filters.</p>
        </div>
      )}

      <ul className="list-grid">
        {entries.map((entry) => (
          <li key={entry.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-ink">{entry.summary}</p>
                <p className="mt-1 text-xs text-muted">
                  {entry.user.name}
                  {entry.user.role === 'SUPER_ADMIN' ? ' · Super Admin' : ''} ·{' '}
                  {new Date(entry.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span
                  className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                    MODULE_STYLE[entry.module] ?? 'bg-panel-2 text-muted'
                  }`}
                >
                  {entry.module}
                </span>
                <p className="mt-1 text-xs text-faint">{relativeTime(entry.createdAt)}</p>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {data && (data.page > 1 || data.hasMore) && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            className="btn-secondary disabled:opacity-40"
            disabled={data.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="text-sm text-muted">Page {data.page}</span>
          <button
            type="button"
            className="btn-secondary disabled:opacity-40"
            disabled={!data.hasMore}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </main>
  );
}
