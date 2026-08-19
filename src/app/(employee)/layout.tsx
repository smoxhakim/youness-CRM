import { redirect } from 'next/navigation';
import { getActiveUser } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';
import { EmployeeNav } from '@/components/employee-nav';

export const dynamic = 'force-dynamic';

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  return (
    <>
      <AppHeader
        name={user.name}
        subtitle={user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Sales Employee'}
      />
      {/* pb-nav keeps content clear of the fixed bottom bar. */}
      <div className="pb-nav">{children}</div>
      <EmployeeNav />
    </>
  );
}
