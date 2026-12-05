import { redirect } from 'next/navigation';
import { getActiveUser } from '@/lib/authz';
import { SignOutButton } from '@/components/sign-out-button';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await getActiveUser();
  if (!user) redirect('/login');

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4">
      <h1 className="text-xl font-bold tracking-tight text-ink">Profile</h1>

      <section className="card space-y-2 text-sm">
        <div>
          <p className="text-xs font-medium text-muted">Name</p>
          <p className="font-medium text-ink">{user.name}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-muted">Email</p>
          <p className="text-ink">{user.email}</p>
        </div>
        {user.phone && (
          <div>
            <p className="text-xs font-medium text-muted">Phone</p>
            <p className="text-ink">{user.phone}</p>
          </div>
        )}
        <div>
          <p className="text-xs font-medium text-muted">Role</p>
          <p className="text-ink">{user.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Sales Employee'}</p>
        </div>
      </section>

      <p className="text-sm text-muted">
        Your administrator manages your account details and password.
      </p>

      <div className="card">
        <SignOutButton />
      </div>
    </main>
  );
}
