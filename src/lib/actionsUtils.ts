import 'server-only';

import { redirect } from 'next/navigation';

import { auth } from './auth';

export async function isLoggedIn() {
  const session = await auth();
  if (!session?.user?.id) redirect('/login');
  return session;
}

export async function currentOwner() {
  const { user } = await isLoggedIn();
  if (!user.hasAccess) redirect('/payment');
  return user.id;
}
