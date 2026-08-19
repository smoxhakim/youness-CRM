import { NextResponse } from 'next/server';
import { getActiveUser, handleRouteError, AuthError } from '@/lib/authz';

// Reads the session cookie, so it can never be statically prerendered.
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // Null covers all of: no cookie, stale token, deleted user, deactivated account.
    const user = await getActiveUser();
    if (!user) throw AuthError.unauthenticated();

    return NextResponse.json({ user });
  } catch (err) {
    return handleRouteError(err);
  }
}
