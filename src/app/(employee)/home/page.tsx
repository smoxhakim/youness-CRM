import { redirect } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getActiveUser } from '@/lib/authz';
import { formatMoney } from '@/lib/money';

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
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="h-page">
        Hello, {user.name.split(' ')[0]}
      </h1>

      {/* One figure leads. On a phone you get a single glance, and that glance
          should answer "how did today go?" */}
      <section className="tile-hero mb-3">
        <p className="label text-accent-ink opacity-70">Your revenue today</p>
        <p className="num-hero mt-1.5">
          {formatMoney(today._sum.total ? today._sum.total.toFixed(2) : '0.00')}
        </p>
        <p className="mt-1.5 text-[10.5px] uppercase tracking-[.08em] text-accent-ink opacity-60">
          since midnight &middot; {today._count} {today._count === 1 ? 'sale' : 'sales'}
        </p>
      </section>

      <Link href="/new-sale" className="btn-primary btn-tall flex w-full">
        Start a new sale
      </Link>

      <Link href="/sales" className="btn-secondary flex w-full">
        View my sales
      </Link>
    </main>
  );
}
