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
        const { id, name, hasAccess, demoAccess } = user;
        return { id, name, email: user.email, hasAccess, demoAccess };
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
        token.demoAccess = user.demoAccess;
      }
      if (trigger === 'update') {
        const account = await prisma.user.findUnique({
          where: { id: token.userId },
          select: { hasAccess: true },
        });
        token.hasAccess = account?.hasAccess ?? false;
        if (demoCheckoutEnabled && account && session?.demoCheckout === 'approved') {
          // Saved on the account, so the next login does not ask for the demo checkout again.
          await prisma.user.update({ where: { id: token.userId }, data: { demoAccess: true } });
          token.demoAccess = true;
        }
      }
      return token;
    },
  },
};

export const { auth, signIn, signOut } = NextAuth(serverConfig);
