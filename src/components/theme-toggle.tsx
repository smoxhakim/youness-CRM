'use client';

import { useEffect, useState } from 'react';

export const THEME_KEY = 'crm-theme';

/**
 * Dark is the default. Light is opt-in and remembered.
 *
 * The <html> attribute is set by an inline script in the layout before paint,
 * so a light-theme user never sees a dark flash on load. This component only
 * mirrors and changes that state.
 */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark');
  }, []);

  function toggle() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (next === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // Private browsing can refuse storage; the toggle still works for this
      // page load, it just will not be remembered.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
      className={`touch-target inline-flex items-center rounded px-3 font-cond text-[11px] font-bold uppercase tracking-[.09em] text-muted transition hover:text-ink ${className}`}
    >
      {theme === 'light' ? 'Dark' : 'Light'}
    </button>
  );
}
