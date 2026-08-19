'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Employee } from '@/lib/apiClient';
import { StatusBadge } from '@/components/status-badge';
import { MIN_PASSWORD_LENGTH, updateEmployeeSchema } from '@/lib/schemas/employee';

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const employeeQuery = useQuery({
    queryKey: ['employees', id],
    queryFn: () => apiFetch<{ employee: Employee }>(`/api/employees/${id}`)
  });

  const employee = employeeQuery.data?.employee;

  // Seed the edit form once the record arrives.
  useEffect(() => {
    if (employee) {
      setForm({ name: employee.name, email: employee.email, phone: employee.phone ?? '' });
    }
  }, [employee]);

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['employees', id] }),
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    ]);
  }

  const updateMutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ employee: Employee }>(`/api/employees/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body)
      }),
    onSuccess: async () => {
      setNotice('Details saved.');
      await refresh();
    }
  });

  const statusMutation = useMutation({
    mutationFn: (action: 'activate' | 'deactivate') =>
      apiFetch<{ employee: Employee }>(`/api/employees/${id}/${action}`, { method: 'POST' }),
    onSuccess: async (_data, action) => {
      setNotice(action === 'activate' ? 'Account reactivated.' : 'Account deactivated.');
      await refresh();
    }
  });

  const passwordMutation = useMutation({
    mutationFn: (password: string) =>
      apiFetch<{ ok: true }>(`/api/employees/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password })
      }),
    onSuccess: () => {
      setNotice('Password reset. Give the new one to the employee.');
      setNewPassword('');
    }
  });

  const activeError =
    formError ??
    employeeQuery.error?.message ??
    updateMutation.error?.message ??
    statusMutation.error?.message ??
    passwordMutation.error?.message ??
    null;

  if (employeeQuery.isPending) {
    return <main className="mx-auto max-w-lg p-4 text-sm text-slate-500">Loading…</main>;
  }

  if (!employee) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-4">
        <Link href="/admin/employees" className="text-sm font-medium text-brand-600">
          ← Employees
        </Link>
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {employeeQuery.error?.message ?? 'Employee not found.'}
        </p>
      </main>
    );
  }

  const isActive = employee.status === 'ACTIVE';

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/employees" className="text-sm font-medium text-brand-600">
          ← Employees
        </Link>
        <div className="mt-2 flex items-center justify-between gap-3">
          <h1 className="truncate text-xl font-bold tracking-tight text-slate-900">
            {employee.name}
          </h1>
          <StatusBadge status={employee.status} />
        </div>
      </div>

      {notice && (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
          {notice}
        </p>
      )}
      {activeError && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {activeError}
        </p>
      )}

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setNotice(null);
          setFormError(null);
          const parsed = updateEmployeeSchema.safeParse(form);
          if (!parsed.success) {
            setFormError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
            return;
          }
          updateMutation.mutate(parsed.data);
        }}
      >
        <h2 className="font-semibold text-slate-900">Details</h2>

        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-sm font-medium text-slate-700">Name</label>
          <input
            id="name"
            className="field"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
          <input
            id="email"
            type="email"
            autoCapitalize="none"
            className="field"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700">Phone</label>
          <input
            id="phone"
            type="tel"
            className="field"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
          />
        </div>

        <button type="submit" disabled={updateMutation.isPending} className="btn-primary w-full">
          {updateMutation.isPending ? 'Saving…' : 'Save details'}
        </button>
      </form>

      <form
        className="card space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setNotice(null);
          setFormError(null);
          if (newPassword.length < MIN_PASSWORD_LENGTH) {
            setFormError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
            return;
          }
          passwordMutation.mutate(newPassword);
        }}
      >
        <h2 className="font-semibold text-slate-900">Reset password</h2>
        <input
          type="text"
          autoComplete="off"
          className="field"
          placeholder="New password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <p className="text-xs text-slate-400">
          Does not end sessions they already have. To cut access now, deactivate the account.
        </p>
        <button type="submit" disabled={passwordMutation.isPending} className="btn-secondary w-full">
          {passwordMutation.isPending ? 'Resetting…' : 'Set new password'}
        </button>
      </form>

      <section className="card space-y-3">
        <h2 className="font-semibold text-slate-900">Account status</h2>
        <p className="text-sm text-slate-500">
          {isActive
            ? 'Deactivating blocks sign-in immediately and ends any session they already have. Their sales, invoices and stock history stay intact.'
            : 'This account cannot sign in. Their historical records are unchanged.'}
        </p>
        <button
          type="button"
          disabled={statusMutation.isPending}
          onClick={() => {
            setNotice(null);
            setFormError(null);
            statusMutation.mutate(isActive ? 'deactivate' : 'activate');
          }}
          className={
            isActive
              ? 'touch-target w-full rounded-xl border border-red-200 bg-red-50 px-5 font-semibold text-red-700 transition hover:bg-red-100'
              : 'btn-primary w-full'
          }
        >
          {statusMutation.isPending
            ? 'Working…'
            : isActive
              ? 'Deactivate account'
              : 'Reactivate account'}
        </button>
      </section>
    </main>
  );
}
