import { redirect } from 'next/navigation';
import { getSession } from '@/lib/authz';

/**
 * Role router. Middleware guarantees a session by the time this renders, but we
 * re-check rather than assume — this is a server component, not a UI hint.
 */
export default async function IndexPage() {
  const session = await getSession();

  if (!session) redirect('/login');
  redirect(session.role === 'SUPER_ADMIN' ? '/admin' : '/home');
}
