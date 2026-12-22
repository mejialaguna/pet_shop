import { Auth } from '@auth/core';

import { serverConfig } from '@/lib/auth';

// Next 14.1 miscompiles NextAuth's NextRequest constructor when AUTH_URL is set.
// Forward a standard Request to the same Auth.js handler with the configured origin.
function handle(request: Request) {
  const origin = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  if (!origin) return Auth(request, serverConfig);
  const url = new URL(request.url);
  const target = new URL(origin);
  url.protocol = target.protocol;
  url.host = target.host;
  return Auth(new Request(url, request), serverConfig);
}

export { handle as GET, handle as POST };
