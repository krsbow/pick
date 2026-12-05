import { NextResponse, type NextRequest } from 'next/server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export function middleware(request: NextRequest) {
  const ip = getClientIp(request.headers);
  // Broad flood protection: max 120 page/API requests per minute per IP
  const limit = checkRateLimit('global', ip, 120, 60 * 1000);
  if (!limit.allowed) {
    return new NextResponse('Too many requests — please wait a moment and try again.', {
      status: 429,
      headers: {
        'Retry-After': String(limit.retryAfterSec),
        'Content-Type': 'text/plain; charset=utf-8',
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/create', '/room/:path*', '/api/:path*'],
};
