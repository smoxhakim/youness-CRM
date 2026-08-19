import { withAuth } from 'next-auth/middleware';
import { NextResponse } from 'next/server';

// TODO: expand matcher to cover all admin-only API routes (employees, settings, etc.)
export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const isAdminPath = req.nextUrl.pathname.startsWith('/admin');

    if (isAdminPath && token?.role !== 'SUPER_ADMIN') {
      return NextResponse.redirect(new URL('/', req.url));
    }

    // TODO: reject unauthenticated access to protected /api routes here too
    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token
    }
  }
);

export const config = {
  matcher: ['/admin/:path*', '/api/employees/:path*', '/api/dashboard/:path*']
};
