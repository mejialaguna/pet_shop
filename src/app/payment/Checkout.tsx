'use client';

import { useSession } from 'next-auth/react';
import { useState } from 'react';
import { FiArrowRight, FiCheckCircle } from 'react-icons/fi';

import { createCheckoutSession } from '@/actions/paymentAction/createCheckOutSession';

export default function Checkout({
  returning,
  cancelled,
  demo,
}: {
  returning: boolean;
  cancelled: boolean;
  demo: boolean;
}) {
  const { update, status } = useSession();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function proceed() {
    setPending(true);
    setMessage('');
    try {
      if (returning) {
        const refreshed = await update(true);
        if (refreshed?.user.hasAccess) {
          window.location.replace('/app/dashboard');
          return;
        }
        setMessage('Your payment is still being confirmed. Wait a moment and check again.');
      } else {
        const url = await createCheckoutSession();
        if (url) {
          window.location.assign(url);
          return;
        }
        setMessage('Checkout is unavailable. Please try again later.');
      }
    } catch {
      setMessage('Could not connect. Please try again.');
    }
    setPending(false);
  }
  return (
    <>
      <h1>{returning ? 'Check your access' : 'Lifetime access'}</h1>
      <p>
        {returning
          ? 'Confirm your payment status to open your dashboard.'
          : demo
            ? 'Test a one-time payment with a sample card. No real payment will be made.'
            : 'Pay once for PetCare. Review the price in Stripe before you pay.'}
      </p>
      <ul className="benefits">
        {['Pet and owner profiles', 'Daily check-ins and care notes', 'No monthly fees'].map((item) => (
          <li key={item}>
            <FiCheckCircle />
            {item}
          </li>
        ))}
      </ul>
      {demo && !returning && <span className="demo-label">Demo checkout</span>}
      {cancelled && <p role="status">Checkout cancelled. You can try again.</p>}
      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}
      <button className="btn" disabled={pending || status === 'loading'} onClick={proceed}>
        {pending ? 'Please wait…' : returning ? 'Check access' : 'Continue to checkout'} <FiArrowRight />
      </button>
    </>
  );
}
