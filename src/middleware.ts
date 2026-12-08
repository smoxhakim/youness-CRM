import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

/**
 * Route prefixes only a Super Admin may touch. These are ALSO checked inside
 * each route handler via `requireAdmin()` — middleware is a first line of
 * defence, not the enforcement point (see ARCHITECTURE.md "Auth & security").
 *
 * Method-scoped rules (e.g. GET /api/settings is Any, PATCH is Admin) are left
 * to the route handlers, which can see the method.
 */
const ADMIN_API_PREFIXES = [
  '/api/employees',
  '/api/dashboard',
  '/api/activity-log',
  '/api/stock-movements'
];

/**
 * Employee-only screens, and where a Super Admin should go instead.
 *
 * Without this an admin who lands on an employee route (browser back button
 * after switching accounts, a restored tab, a bookmark) renders inside the
 * employee shell with no way back to the admin area but signing out.
 */
const EMPLOYEE_ONLY_ROUTES: Array<{ match: RegExp; redirect: (pathname: string) => string }> = [
  // Keep the record they were looking at, just show it in the admin view.
  { match: /^\/sales(\/.*)?$/, redirect: (pathname) => `/admin${pathname}` },
  { match: /^\/products(\/.*)?$/, redirect: (pathname) => `/admin${pathname}` },
  // The sale flow itself is shared: admins sell from /admin/new-sale.
  { match: /^\/new-sale$/, redirect: () => '/admin/new-sale' },
  { match: /^\/(home|profile)$/, redirect: () => '/admin' }
];

function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: message, code }, { status });
}

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const { pathname, search } = req.nextUrl;
    const isApi = pathname.startsWith('/api');

    if (!token) {
      // API clients get a machine-readable 401; humans get sent to the login page.
      if (isApi) return jsonError(401, 'UNAUTHENTICATED', 'You must be signed in.');

      const loginUrl = new URL('/login', req.url);
      loginUrl.searchParams.set('callbackUrl', `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }

    const isSuperAdmin = token.role === 'SUPER_ADMIN';

    if (pathname.startsWith('/admin') && !isSuperAdmin) {
      return NextResponse.redirect(new URL('/', req.url));
    }

    if (isSuperAdmin && !isApi) {
      const employeeRoute = EMPLOYEE_ONLY_ROUTES.find((route) => route.match.test(pathname));
      if (employeeRoute) {
        return NextResponse.redirect(new URL(employeeRoute.redirect(pathname), req.url));
      }
    }

    if (isApi && !isSuperAdmin && ADMIN_API_PREFIXES.some((p) => pathname.startsWith(p))) {
      return jsonError(403, 'FORBIDDEN', 'Super Admin access only.');
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      // Always run the middleware function above so it can decide between a
      // JSON 401 and a redirect. Returning `!!token` here would redirect API
      // calls to an HTML login page instead.
      authorized: () => true
    }
  }
);

export const config = {
  matcher: [
    /*
     * Protect everything except:
     *  - /api/auth/*   NextAuth's own endpoints (login must be reachable)
     *  - /login        the sign-in page
     *
     * The exclusions are anchored so they match those routes only. A bare
     * `login` prefix would also exempt a future /login-help or /logins route
     * from every check in here.
     *  - static assets and metadata files
     */
    '/((?!api/auth/|login$|login\\?|_next/static|_next/image|favicon.ico|robots.txt|manifest.webmanifest).*)'
  ]
};
