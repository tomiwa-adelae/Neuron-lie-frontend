import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const AUTH_PATHS = new Set(['/login', '/register']);
const ACCESS_COOKIE = 'access_token';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isAuthPath = AUTH_PATHS.has(pathname);
  const hasSession = request.cookies.has(ACCESS_COOKIE);

  if (isAuthPath && hasSession) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  if (!isAuthPath && !hasSession) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)',
  ],
};
