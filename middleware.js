import { NextResponse } from 'next/server';

export function middleware(request) {
  if (process.env.CANONICAL_REDIRECT !== 'true') return NextResponse.next();
  const host = request.headers.get('host') || '';
  if (host === 'anirudh-kumar.vercel.app') {
    const url = request.nextUrl.clone();
    url.protocol = 'https';
    url.host = 'anirudhkumar.in';
    return NextResponse.redirect(url, 308);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
