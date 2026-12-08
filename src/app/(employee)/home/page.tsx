import { redirect } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getActiveUser } from '@/lib/authz';
import { formatMoney } from '@/lib/money';
import { ProductShowcase } from '@/components/product-showcase';

export const metadata = { title: 'Home — Wholesale CRM' };

export const dynamic = 'force-dynamic';

export default async function EmployeeHomePage() {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  // Scoped to this employee: their own numbers, not the shop's.
  const today = await prisma.sale.aggregate({
    where: { employeeId: user.id, createdAt: { gte: startOfDay } },
    _sum: { total: true },
    _count: true
  });

  return (
    <main className="mx-auto max-w-6xl space-y-3 p-4">
      {/* Compact: the showcase below is where the work happens. */}
      <header className="flex items-end justify-between gap-3">
        <h1 className="h-page">Hello, {user.name.split(' ')[0]}</h1>
        <Link href="/sales" className="text-right">
          <span className="label block">Today</span>
          <span className="tabular block text-base font-extrabold text-ink">
            {formatMoney(today._sum.total ? today._sum.total.toFixed(2) : '0.00')}
          </span>
          <span className="meta block">
            {today._count} {today._count === 1 ? 'sale' : 'sales'}
          </span>
        </Link>
      </header>

      <ProductShowcase role="EMPLOYEE" />
    </main>
  );
}
