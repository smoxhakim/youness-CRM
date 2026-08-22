import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getActiveUser, isAdmin } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';

export const dynamic = 'force-dynamic';

const NAV = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/sales', label: 'Sales' },
  { href: '/admin/products', label: 'Products' },
  { href: '/admin/inventory', label: 'Inventory' },
  { href: '/admin/stock-movements', label: 'Movements' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/invoices', label: 'Invoices' },
  { href: '/admin/employees', label: 'Employees' },
  { href: '/admin/activity', label: 'Activity' },
  { href: '/admin/settings', label: 'Settings' }
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Middleware gates /admin on the token; this also catches a deactivated or
  // demoted account whose token is still within its lifetime.
  const user = await getActiveUser();
  if (!user) redirect('/login');
  if (!isAdmin({ userId: user.id, role: user.role })) redirect('/home');

  return (
    <>
      <AppHeader name={user.name} subtitle="Super Admin" />

      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              // shrink-0 matters: without it the flex items compress their own
              // padding on a narrow screen and the labels visually run together
              // instead of scrolling.
              className="touch-target inline-flex shrink-0 items-center whitespace-nowrap px-4 text-sm font-medium text-slate-600 transition hover:text-slate-900"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>

      {children}
    </>
  );
}
