'use server';

import Stripe from 'stripe';

import { isLoggedIn } from '@/lib/actionsUtils';
import { demoCheckoutEnabled } from '@/lib/checkout';
import prisma from '@/lib/prisma';

export async function createCheckoutSession() {
  const { user } = await isLoggedIn();
  if (user.hasAccess) return '/app/dashboard';
  if (demoCheckoutEnabled) return '/payment?checkout=demo';
  // A payment may have settled in another tab before this session refreshed.
  const account = await prisma.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { hasAccess: true, email: true },
  });
  if (account.hasAccess) return '/payment?success=true';

  const { STRIPE_SECRET_KEY, STRIPE_PRICE_ID, CANONICAL_URL } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_PRICE_ID || !CANONICAL_URL) return null;

  try {
    const stripe = new Stripe(STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.create({
      customer_email: account.email,
      client_reference_id: user.id,
      line_items: [{ price: STRIPE_PRICE_ID, quantity: 1 }],
      mode: 'payment',
      success_url: `${CANONICAL_URL}/payment?success=true`,
      cancel_url: `${CANONICAL_URL}/payment?cancelled=true`,
    });
    return session.url;
  } catch (error) {
    // Stripe messages can include parts of the secret key.
    if (error instanceof Stripe.errors.StripeError) {
      // eslint-disable-next-line no-console
      console.error('Stripe checkout failed', error.type, error.code);
      return null;
    }
    throw error;
  }
}
