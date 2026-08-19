'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, type Employee } from '@/lib/apiClient';
import { createEmployeeSchema, MIN_PASSWORD_LENGTH } from '@/lib/schemas/employee';

export default function NewEmployeePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [fieldError, setFieldError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (body: unknown) =>
      apiFetch<{ employee: Employee }>('/api/employees', {
        method: 'POST',
        body: JSON.stringify(body)
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      router.push('/admin/employees');
    }
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFieldError(null);

    // Same schema the API validates with, so the user sees the error before a round trip.
    const parsed = createEmployeeSchema.safeParse(form);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? 'Check the form and try again.');
      return;
    }

    mutation.mutate(parsed.data);
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const errorMessage = fieldError ?? (mutation.error ? mutation.error.message : null);

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <div>
        <Link href="/admin/employees" className="text-sm font-medium text-brand-600">
          ← Employees
        </Link>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">New employee</h1>
        <p className="mt-1 text-sm text-slate-500">
          You set the password and pass it to them. There is no self-signup.
        </p>
      </div>

      <form onSubmit={onSubmit} className="card space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="name" className="block text-sm font-medium text-slate-700">
            Full name
          </label>
          <input id="name" className="field" value={form.name} onChange={set('name')} required />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoCapitalize="none"
            className="field"
            value={form.email}
            onChange={set('email')}
            required
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="phone" className="block text-sm font-medium text-slate-700">
            Phone <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="phone"
            type="tel"
            inputMode="tel"
            className="field"
            value={form.phone}
            onChange={set('phone')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="password"
            type="text"
            autoComplete="off"
            className="field"
            value={form.password}
            onChange={set('password')}
            required
          />
          <p className="text-xs text-slate-400">
            At least {MIN_PASSWORD_LENGTH} characters. Shown in plain text so you can copy it.
          </p>
        </div>

        {errorMessage && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {errorMessage}
          </p>
        )}

        <button type="submit" disabled={mutation.isPending} className="btn-primary w-full">
          {mutation.isPending ? 'Creating…' : 'Create employee'}
        </button>
      </form>
    </main>
  );
}
