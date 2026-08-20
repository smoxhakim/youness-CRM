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
      <h1 className="text-xl font-bold tracking-tight text-slate-900">
        Hello, {user.name.split(' ')[0]}
      </h1>

      <section className="grid grid-cols-2 gap-3">
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Your sales today</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{today._count}</p>
        </div>
        <div className="card">
          <p className="text-xs font-medium text-slate-500">Your revenue today</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {formatMoney(today._sum.total ? today._sum.total.toFixed(2) : '0.00')}
          </p>
        </div>
      </section>

      <Link href="/new-sale" className="btn-primary flex h-14 w-full text-base">
        Start a new sale
      </Link>

      <Link href="/sales" className="btn-secondary flex w-full">
        View my sales
      </Link>
    </main>
  );
}
