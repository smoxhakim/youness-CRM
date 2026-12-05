import { redirect } from 'next/navigation';
import { getActiveUser, isAdmin } from '@/lib/authz';
import { AppHeader } from '@/components/app-header';
import { AdminTabs, AdminBottomNav } from '@/components/admin-nav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Middleware gates /admin on the token; this also catches a deactivated or
  // demoted account whose token is still within its lifetime.
  const user = await getActiveUser();
  if (!user) redirect('/login');
  if (!isAdmin({ userId: user.id, role: user.role })) redirect('/home');

  return (
    <>
      <AppHeader name={user.name} subtitle="Super Admin" />
      <AdminTabs />
      {/* pb-nav clears the fixed bottom bar on phones; the bar is hidden at lg. */}
      <div className="pb-nav lg:pb-0">{children}</div>
      <AdminBottomNav />
    </>
  );
}
