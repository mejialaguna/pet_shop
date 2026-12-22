import Stripe from 'stripe';

import prisma from '@/lib/prisma';

export async function POST(request: Request) {
  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET } = process.env;
  const signature = request.headers.get('stripe-signature');
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET || !signature) return new Response(null, { status: 400 });

  const stripe = new Stripe(STRIPE_SECRET_KEY);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, STRIPE_WEBHOOK_SECRET);
  } catch {
    return new Response(null, { status: 400 });
  }

  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object;
    if (session.payment_status === 'paid' && session.mode === 'payment' && session.customer_email) {
      await prisma.user.update({
        where: { email: session.customer_email, id: session.client_reference_id ?? undefined },
        data: { hasAccess: true },
      });
    }
  }
  return new Response(null, { status: 200 });
}
