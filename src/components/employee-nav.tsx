'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Bottom navigation, because employees work one-handed on a phone at a counter.
 * New Sale sits in the middle and is visually dominant: it is the action they
 * perform dozens of times a day, and everything else is occasional.
 */
const ITEMS = [
  { href: '/home', label: 'Home' },
  { href: '/sales', label: 'Sales' },
  { href: '/new-sale', label: 'New Sale', primary: true },
  { href: '/products', label: 'Products' },
  { href: '/profile', label: 'Profile' }
];

export function EmployeeNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto flex max-w-lg items-stretch">
        {ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          if (item.primary) {
            return (
              <li key={item.href} className="flex flex-1 items-center justify-center px-1 py-2">
                <Link
                  href={item.href}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
                >
                  {item.label}
                </Link>
              </li>
            );
          }

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition ${
                  active ? 'text-brand-600' : 'text-slate-500'
                }`}
              >
                <span
                  aria-hidden
                  className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-brand-600' : 'bg-transparent'}`}
                />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
