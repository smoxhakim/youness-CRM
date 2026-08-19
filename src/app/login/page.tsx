import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/authz';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in — Wholesale CRM' };

export default async function LoginPage() {
  // Already signed in? '/' routes on to the right home for this role.
  const session = await getSession();
  if (session) redirect('/');

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Wholesale CRM</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to continue</p>
        </div>

        <div className="card">
          <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
            <LoginForm />
          </Suspense>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Accounts are created by your administrator.
        </p>
      </div>
    </main>
  );
}
