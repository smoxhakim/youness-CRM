'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';

/**
 * `callbackUrl` comes from the query string, so it is attacker-controlled: a
 * crafted /login?callbackUrl=https://evil.example link would bounce the user
 * off-site the moment they sign in, with the login itself looking genuine.
 * Only same-origin relative paths are allowed through.
 */
function safeCallbackUrl(raw: string | null): string {
  if (!raw) return '/';
  // '//host' is protocol-relative and '/\host' is normalised to it by browsers;
  // both leave the origin despite starting with a slash.
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await signIn('credentials', {
      redirect: false,
      email: email.trim(),
      password
    });

    if (!res || res.error) {
      // NextAuth returns the literal string 'CredentialsSignin' when authorize()
      // returns null, and the thrown message for deactivated / rate-limited accounts.
      setError(
        !res?.error || res.error === 'CredentialsSignin'
          ? 'Invalid email or password.'
          : res.error
      );
      setSubmitting(false);
      return;
    }

    // Land on '/', which routes to the admin or employee home by role.
    router.replace(callbackUrl);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field"
          placeholder="you@business.com"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-sm font-medium text-slate-700">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field"
          placeholder="••••••••"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      <button type="submit" disabled={submitting} className="btn-primary w-full">
        {submitting ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
