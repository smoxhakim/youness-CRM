import { redirect } from 'next/navigation';
import { getActiveUser } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';

export const metadata = { title: 'Home — Wholesale CRM' };

export const dynamic = 'force-dynamic';

export default async function EmployeeHomePage() {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  return (
    <>
      <AppHeader name={user.name} subtitle={user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Sales Employee'} />

      <main className="mx-auto max-w-5xl space-y-4 p-4 pb-nav">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Hello, {user.name.split(' ')[0]}
        </h1>

        <div className="card">
          <p className="text-sm text-slate-500">
            Your sales tools appear here as they ship. The New Sale flow arrives in Milestone 5.
          </p>
        </div>
      </main>
    </>
  );
}
