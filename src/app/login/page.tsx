import { redirect } from 'next/navigation';
import { getSession } from '@/lib/authz';
import { LoginForm } from './login-form';

export const metadata = { title: 'Sign in — Wholesale CRM' };

// Reads the session cookie, so it is never statically prerendered.
export const dynamic = 'force-dynamic';

/**
 * `callbackUrl` is attacker-controlled (anyone can craft the link), so it is
 * sanitised here rather than trusted: only same-origin relative paths survive.
 * '//host' and '/\\host' both leave the origin despite starting with a slash.
 */
function safeCallbackUrl(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  return value;
}

export default async function LoginPage({
  searchParams
}: {
  searchParams: { callbackUrl?: string | string[] };
}) {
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
          <LoginForm callbackUrl={safeCallbackUrl(searchParams.callbackUrl)} />
        </div>

        <p className="mt-6 text-center text-xs text-slate-400">
          Accounts are created by your administrator.
        </p>
      </div>
    </main>
  );
}
