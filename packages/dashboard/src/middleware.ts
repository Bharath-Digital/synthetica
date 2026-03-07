import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

// Public paths that don't require authentication
const PUBLIC_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/auth/callback',
];

// Marketing routes (route group)
const MARKETING_PATTERN = /^\/($|(?!dashboard|login|signup|forgot-password|reset-password|auth|api|_next|favicon))/;

function isPublicPath(pathname: string): boolean {
  // Check explicit public paths
  if (PUBLIC_PATHS.some((path) => pathname.startsWith(path))) {
    return true;
  }

  // Check marketing routes (root and any non-protected routes)
  if (MARKETING_PATTERN.test(pathname)) {
    return true;
  }

  // Static files and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.includes('.') // Static files like favicon.ico
  ) {
    return true;
  }

  return false;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // For protected routes (e.g., /dashboard/*), check for session
  if (pathname.startsWith('/dashboard')) {
    // Check for Supabase auth cookies
    const accessToken = request.cookies.get('sb-access-token')?.value;
    const refreshToken = request.cookies.get('sb-refresh-token')?.value;

    // Also check for the combined auth cookie (Supabase v2 format)
    const authCookieKey = Object.keys(
      Object.fromEntries(request.cookies.getAll().map((c) => [c.name, c.value]))
    ).find((key) => key.startsWith('sb-') && key.endsWith('-auth-token'));

    const authToken = authCookieKey
      ? request.cookies.get(authCookieKey)?.value
      : null;

    // If no tokens found, redirect to login
    if (!accessToken && !refreshToken && !authToken) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(loginUrl);
    }

    // Validate the session if we have Supabase configured
    if (supabaseUrl && supabaseAnonKey && supabaseUrl !== 'https://placeholder.supabase.co') {
      try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey, {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
          },
        });

        // If we have an auth token, try to parse and validate it
        if (authToken) {
          try {
            const parsed = JSON.parse(authToken);
            const token = parsed?.access_token || parsed?.[0]?.access_token;
            if (token) {
              const { data: { user }, error } = await supabase.auth.getUser(token);
              if (error || !user) {
                const loginUrl = new URL('/login', request.url);
                loginUrl.searchParams.set('redirect', pathname);
                return NextResponse.redirect(loginUrl);
              }
            }
          } catch {
            // Token parsing failed, but continue - the client-side auth will handle it
          }
        }
      } catch {
        // Supabase client creation failed, allow request to continue
        // Client-side auth will handle the redirect if needed
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
