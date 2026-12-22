// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { User } from 'next-auth';

declare module 'next-auth' {
  interface User {
    hasAccess: boolean;
    demoAccess?: boolean;
    email: string;
  }

  interface Session {
    user: User & {
      id: string;
    };
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    userId: string;
    demoAccess?: boolean;
    email: string;
    hasAccess: boolean;
  }
}
