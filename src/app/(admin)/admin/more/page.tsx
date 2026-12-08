import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ADMIN_SECTIONS } from '@/lib/adminSections';

export const metadata = { title: 'More — Wholesale CRM' };
export const dynamic = 'force-dynamic';

/**
 * The overflow menu for the phone bottom bar. Each row carries a count so the
 * menu tells the owner something rather than being a list of links.
 */
export default async function AdminMorePage() {
  const [invoices, products, movements, customers, employees, activity] = await Promise.all([
    prisma.invoice.count(),
    prisma.product.count({ where: { status: 'ACTIVE' } }),
    prisma.stockMovement.count(),
    prisma.customer.count(),
    prisma.user.count({ where: { role: 'EMPLOYEE' } }),
    prisma.activityLog.count()
  ]);

  const counts: Record<string, string> = {
    '/admin/invoices': String(invoices),
    '/admin/products': String(products),
    '/admin/stock-movements': String(movements),
    '/admin/customers': String(customers),
    '/admin/employees': String(employees),
    '/admin/activity': String(activity),
    '/admin/settings': '›'
  };

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="h-page">More</h1>

      <div className="rounded border border-line bg-panel shadow-card">
        {ADMIN_SECTIONS.filter((s) => !s.bar).map((s) => (
          <Link key={s.href} href={s.href} className="row">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{s.label}</p>
              <p className="meta">{s.blurb}</p>
            </div>
            <span className="tabular shrink-0 text-muted">{counts[s.href]}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
