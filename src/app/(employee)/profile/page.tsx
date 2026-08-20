import { redirect } from 'next/navigation';
import { getActiveUser } from '@/lib/authz';
import { SignOutButton } from '@/components/sign-out-button';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold tracking-tight text-slate-900">Profile</h1>

      <section className="card space-y-2 text-sm">
        <div>
          <p className="text-xs font-medium text-slate-500">Name</p>
          <p className="font-medium text-slate-900">{user.name}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Email</p>
          <p className="text-slate-900">{user.email}</p>
        </div>
        {user.phone && (
          <div>
            <p className="text-xs font-medium text-slate-500">Phone</p>
            <p className="text-slate-900">{user.phone}</p>
          </div>
        )}
        <div>
          <p className="text-xs font-medium text-slate-500">Role</p>
          <p className="text-slate-900">{user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Sales Employee'}</p>
        </div>
      </section>

      <p className="text-sm text-slate-500">
        Your administrator manages your account details and password.
      </p>

      <div className="card">
        <SignOutButton />
      </div>
    </main>
  );
}
