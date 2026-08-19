import { redirect } from 'next/navigation';
import { getActiveUser, isAdmin } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';

export const metadata = { title: 'Dashboard — Wholesale CRM' };

// Session-dependent, so never statically cached.
export const dynamic = 'force-dynamic';

/** Placeholder metric card. Real numbers arrive with /api/dashboard/summary in Milestone 7. */
function MetricCard({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="card">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-slate-300">—</p>
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </div>
  );
}

export default async function AdminDashboardPage() {
  // Middleware already gated this path, but it can only read the token. This is
  // the check that also catches a deactivated or demoted account.
  const user = await getActiveUser();
  if (!user) redirect('/login');
  if (!isAdmin({ userId: user.id, role: user.role })) redirect('/home');

  return (
    <>
      <AppHeader name={user.name} subtitle="Super Admin" />

      <main className="mx-auto max-w-5xl space-y-6 p-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Business overview, last 30 days.</p>
        </div>

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard label="Today's revenue" hint="Milestone 7" />
          <MetricCard label="Today's sales" hint="Milestone 7" />
          <MetricCard label="Low stock" hint="Milestone 3" />
          <MetricCard label="Customers" hint="Milestone 4" />
        </section>

        <section className="card">
          <h2 className="font-semibold text-slate-900">Setup progress</h2>
          <p className="mt-1 text-sm text-slate-500">
            Milestone 1 is complete: authentication, roles, and this protected shell. Employees,
            products, and the sale flow land in the milestones ahead.
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex items-center gap-2 text-slate-700">
              <span aria-hidden className="text-green-600">✓</span> Auth, roles &amp; protected routes
            </li>
            <li className="flex items-center gap-2 text-slate-400">
              <span aria-hidden>○</span> Employee management
            </li>
            <li className="flex items-center gap-2 text-slate-400">
              <span aria-hidden>○</span> Products &amp; inventory
            </li>
            <li className="flex items-center gap-2 text-slate-400">
              <span aria-hidden>○</span> Customers
            </li>
            <li className="flex items-center gap-2 text-slate-400">
              <span aria-hidden>○</span> Sales &amp; invoices
            </li>
          </ul>
        </section>
      </main>
    </>
  );
}
