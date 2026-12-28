import { NextResponse } from 'next/server';

// Auth guard (Next.js 16 "proxy" convention, formerly middleware).
// Runs before every matched request and checks the session cookie that the
// client mirrors on login (see setSession in lib/client.js):
//  - protected page + no session  -> /login?next=<original page>
//  - /login or /register + session -> straight to `next` (or "/")
const SESSION_COOKIE = 'deshbook_session';
const PROTECTED_EXACT = new Set(['/profile', '/account', '/notifications', '/settings', '/friends', '/logs']);

function isProtected(pathname) {
  return PROTECTED_EXACT.has(pathname) || pathname === '/post/create' || pathname === '/messages' || pathname.startsWith('/messages/');
}

function sanitizeNext(next) {
  if (typeof next !== 'string') return '/';
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/login') || next.startsWith('/register')) return '/';
  return next;
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);

  if (isProtected(pathname) && !hasSession) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }

  if ((pathname === '/login' || pathname === '/register') && hasSession) {
    return NextResponse.redirect(new URL(sanitizeNext(request.nextUrl.searchParams.get('next')), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/profile',
    '/account',
    '/messages',
    '/messages/:path*',
    '/notifications',
    '/settings',
    '/friends',
    '/login',
    '/register',
    '/logs',
    '/post/create',
  ],
};
