import type { NextAuthConfig } from 'next-auth';

import { demoCheckoutEnabled } from './checkout';

// Shared with middleware. Keep database and password handling in the Node runtime.
export const authConfig = {
  pages: { signIn: '/login' },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isPublic = ['/', '/login', '/signup'].includes(pathname);
      if (!auth?.user?.id) return isPublic;
      if (!auth.user.hasAccess) {
        return pathname === '/payment' || Response.redirect(new URL('/payment', request.nextUrl));
      }
      if (isPublic || pathname === '/payment') {
        return Response.redirect(new URL('/app/dashboard', request.nextUrl));
      }
      return true;
    },
    session({ session, token }) {
      session.user.id = token.userId;
      session.user.demoAccess = demoCheckoutEnabled && token.demoAccess === true && !token.hasAccess;
      session.user.hasAccess = token.hasAccess || session.user.demoAccess;
      return session;
    },
  },
} satisfies NextAuthConfig;
