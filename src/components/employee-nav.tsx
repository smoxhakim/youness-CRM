'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Bottom navigation: employees work one-handed on a phone at a counter.
 * New Sale sits in the middle and is the only filled control, because it is
 * the action performed dozens of times a day.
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
    <nav className="fixed inset-x-0 bottom-0 z-20 flex items-stretch border-t border-line bg-surface-deep pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex w-full max-w-lg items-stretch">
        {ITEMS.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);

          if (item.primary) {
            return (
              <div key={item.href} className="flex flex-[1.35] items-center px-1.5 py-1.5">
                <Link
                  href={item.href}
                  className="flex h-[50px] w-full items-center justify-center rounded bg-accent font-cond text-xs font-extrabold uppercase tracking-[.08em] text-accent-ink active:scale-[0.98]"
                >
                  {item.label}
                </Link>
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex h-16 flex-1 items-center justify-center font-cond text-[10.5px] font-semibold uppercase tracking-[.08em] transition ${
                active ? 'text-accent-text' : 'text-muted'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
