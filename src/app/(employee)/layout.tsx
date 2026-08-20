import { redirect } from 'next/navigation';
import { getActiveUser } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';
import { EmployeeNav } from '@/components/employee-nav';

export const dynamic = 'force-dynamic';

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  // Middleware already routes admins to /admin; this catches anything that
  // reaches the layout another way, so an admin can never render the employee
  // shell and get stranded in it.
  if (user.role === 'SUPER_ADMIN') redirect('/admin');

  return (
    <>
      <AppHeader name={user.name} subtitle="Sales Employee" />
      {/* pb-nav keeps content clear of the fixed bottom bar. */}
      <div className="pb-nav">{children}</div>
      <EmployeeNav />
    </>
  );
}
