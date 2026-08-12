import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_NAME, verifySessionValue } from './lib/session';

export async function middleware(req: NextRequest) {
  const role = await verifySessionValue(req.cookies.get(COOKIE_NAME)?.value);
  const { pathname } = req.nextUrl;

  const needsAdmin = pathname.startsWith('/admin');
  const isApi = pathname.startsWith('/api/');

  if (!role || (needsAdmin && role !== 'admin')) {
    if (isApi) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/portal/:path*', '/admin/:path*', '/api/files/:path*', '/api/uploads/:path*'],
};
