'use client';

import { signOut } from 'next-auth/react';

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: '/login' })}
      className="touch-target inline-flex items-center rounded px-3 font-cond text-[11px] font-bold uppercase tracking-[.1em] text-muted transition hover:text-ink"
    >
      Sign out
    </button>
  );
}
