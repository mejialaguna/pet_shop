import bcrypt from 'bcryptjs';
import NextAuth, { type NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

import { authConfig } from './auth.config';
import { demoCheckoutEnabled } from './checkout';
import prisma from './prisma';
import { authSchema } from './validations';

export const serverConfig: NextAuthConfig = {
  ...authConfig,
  providers: [
    Credentials({
      async authorize(credentials) {
        const parsed = authSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
        if (!user || !(await bcrypt.compare(password, user.password))) return null;
        return { id: user.id, name: user.name, email: user.email, hasAccess: user.hasAccess };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.userId = user.id!;
        token.email = user.email!;
        token.hasAccess = user.hasAccess;
      }
      if (trigger === 'update') {
        const account = await prisma.user.findUnique({
          where: { id: token.userId },
          select: { hasAccess: true },
        });
        token.hasAccess = account?.hasAccess ?? false;
        if (demoCheckoutEnabled && account && session?.demoCheckout === 'approved') {
          token.demoAccess = true;
        }
      }
      return token;
    },
  },
};

export const { auth, signIn, signOut } = NextAuth(serverConfig);
