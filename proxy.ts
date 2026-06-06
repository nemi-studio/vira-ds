import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';

const isPublicRoute = createRouteMatcher([
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/figma/plugin',
  '/api/test-sync',
  '/api/stripe/webhook',
  '/api/cron/(.*)',
  '/api/admin/users/(.*)',
  '/api/admin/migrations/(.*)',
]);

const isOnboardingGatedPage = createRouteMatcher([
  '/',
  '/dashboard(.*)',
]);

export default clerkMiddleware(async (auth, request) => {
  // CORS pass-through for Figma plugin
  if (request.nextUrl.pathname === '/api/figma/plugin') {
    const response = NextResponse.next();
    response.headers.set('Access-Control-Allow-Origin', '*');
    response.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type');
    return response;
  }

  // Protect all non-public routes
  if (!isPublicRoute(request)) {
    await auth.protect();
  }

  // Onboarding redirect — only for page routes, never for /onboarding itself
  if (
    isOnboardingGatedPage(request) &&
    request.nextUrl.pathname !== '/onboarding'
  ) {
    try {
      const meUrl = new URL('/api/me', request.url);
      const meRes = await fetch(meUrl.toString(), {
        headers: { cookie: request.headers.get('cookie') ?? '' },
      });
      if (meRes.ok) {
        const me = await meRes.json();
        if (!me.onboardingComplete || !me.orgId) {
          return NextResponse.redirect(new URL('/onboarding', request.url));
        }
      }
    } catch {
      // If the check fails, allow through — don't block the app on a redirect check error
    }
  }
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
