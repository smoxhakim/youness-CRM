'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Admin has ten sections and a bottom bar holds five.
 *
 * So the four the owner touches daily live in the bar and the rest sit behind
 * More. On desktop the same sections become a single tab row, because there
 * the width exists and hiding things behind a menu would only add a click.
 */
export const ADMIN_SECTIONS = [
  { href: '/admin', label: 'Dashboard', short: 'Home', bar: true },
  { href: '/admin/sales', label: 'Sales', short: 'Sales', bar: true },
  { href: '/admin/inventory', label: 'Inventory', short: 'Stock', bar: true },
  { href: '/admin/invoices', label: 'Invoices', short: 'Invoices', bar: true },
  { href: '/admin/products', label: 'Products' },
  { href: '/admin/stock-movements', label: 'Movements' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/employees', label: 'Employees' },
  { href: '/admin/activity', label: 'Activity' },
  { href: '/admin/settings', label: 'Settings' }
];

function isActive(pathname: string, href: string) {
  // /admin would otherwise match every admin page.
  if (href === '/admin') return pathname === '/admin';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav className="hidden border-b border-line bg-panel lg:block">
      <div className="mx-auto flex max-w-6xl gap-0 overflow-x-auto px-4">
        {ADMIN_SECTIONS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className={`shrink-0 whitespace-nowrap border-b-[3px] px-4 py-3 font-cond text-[13px] font-semibold uppercase tracking-[.07em] transition ${
              isActive(pathname, s.href)
                ? 'border-accent bg-accent text-accent-ink'
                : 'border-transparent text-muted hover:text-ink'
            }`}
          >
            {s.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function AdminBottomNav() {
  const pathname = usePathname();
  const bar = ADMIN_SECTIONS.filter((s) => s.bar);
  // Any section not in the bar counts as being "under More", so the tab stays
  // lit while you are on one of them.
  const moreActive = ADMIN_SECTIONS.some((s) => !s.bar && isActive(pathname, s.href)) ||
    pathname === '/admin/more';

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 flex items-stretch border-t border-line bg-surface-deep pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="mx-auto flex w-full max-w-lg items-stretch">
        {bar.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className={`flex h-16 flex-1 items-center justify-center font-cond text-[10.5px] font-semibold uppercase tracking-[.08em] transition ${
              isActive(pathname, s.href) ? 'text-accent-text' : 'text-muted'
            }`}
          >
            {s.short}
          </Link>
        ))}
        <Link
          href="/admin/more"
          className={`flex h-16 flex-1 items-center justify-center font-cond text-[10.5px] font-semibold uppercase tracking-[.08em] transition ${
            moreActive ? 'text-accent-text' : 'text-muted'
          }`}
        >
          More
        </Link>
      </div>
    </nav>
  );
}
