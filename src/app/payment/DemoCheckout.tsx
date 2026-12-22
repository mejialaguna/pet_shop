'use client';

import Image from 'next/image';
import { useSession } from 'next-auth/react';
import { useEffect, useRef, useState } from 'react';
import { FiArrowLeft, FiArrowRight, FiCheck, FiCreditCard, FiInfo, FiLoader, FiLock } from 'react-icons/fi';

import milo from '../../../public/milo.webp';
import Brand from '../components/Brand';

const total = '$199.99';
const cards = {
  approved: '4242 4242 4242 4242',
  declined: '4000 0000 0000 0002',
};

export default function DemoCheckout({ email, name }: { email: string; name: string }) {
  const { update, status } = useSession();
  const [card, setCard] = useState<keyof typeof cards>('approved');
  const [step, setStep] = useState<'ready' | 'processing' | 'success'>('ready');
  const [error, setError] = useState('');
  const pending = step === 'processing';
  const complete = step === 'success';
  const confirmation = useRef<HTMLHeadingElement>(null);

  // The Pay button is gone by now, so move focus to the result.
  useEffect(() => {
    if (complete) confirmation.current?.focus();
  }, [complete]);

  async function pay() {
    if (pending) return;
    setStep('processing');
    setError('');
    try {
      await new Promise((resolve) => setTimeout(resolve, 800));
      if (card === 'declined') {
        setError('This test card was declined. Choose the approved card and try again.');
      } else {
        const refreshed = await update({ demoCheckout: 'approved' });
        if (refreshed?.user.hasAccess) {
          setStep('success');
          return;
        }
        setError('Could not activate demo access. Refresh the page and try again.');
      }
    } catch {
      setError('Could not connect. Please try again.');
    }
    setStep('ready');
  }

  return (
    <main className="checkout-screen">
      <div className="checkout-columns">
        <section className="order-summary" aria-label="Order summary">
          <div className="checkout-top">
            {!complete && (
              <a href="/payment?cancelled=true" aria-label="Cancel checkout">
                <FiArrowLeft />
              </a>
            )}
            <Brand />
            <span className="demo-label">Test mode</span>
          </div>
          <h1>PetCare lifetime access</h1>
          <p className="order-total">
            {total} <small>USD</small>
          </p>
          <div className="order-product">
            <Image unoptimized src={milo} alt="" width={60} height={60} />
            <div>
              <strong>PetCare</strong>
              <span>One-time payment</span>
            </div>
            <strong>{total}</strong>
          </div>
          <div className="order-line">
            <span>Subtotal</span>
            <span>{total}</span>
          </div>
          <div className="order-line">
            <strong>{complete ? 'Demo total' : 'Total due'}</strong>
            <strong>{total}</strong>
          </div>
        </section>
        <section className="payment-sheet" aria-label="Demo payment">
          {complete ? (
            <div className="payment-confirmation">
              <span>
                <FiCheck />
              </span>
              <h2 ref={confirmation} tabIndex={-1}>
                Demo payment successful
              </h2>
              <p>No money was charged. You have dashboard access until you log out.</p>
              <a className="pay-button" href="/app/dashboard">
                Open dashboard <FiArrowRight />
              </a>
            </div>
          ) : (
            <>
              <h2>Pay with card</h2>
              <p className="test-notice">
                <FiInfo />
                This is a simulation. Only sample cards are available.
              </p>
              <div className="payment-field">
                Email
                <div className="payment-value">{email}</div>
              </div>
              <label className="payment-field">
                Test card
                <select
                  disabled={pending}
                  value={card}
                  onChange={(event) => {
                    setCard(event.target.value as keyof typeof cards);
                    setError('');
                  }}
                >
                  <option value="approved">Visa •••• 4242 — Approved</option>
                  <option value="declined">Visa •••• 0002 — Declined</option>
                </select>
              </label>
              <div className="payment-field">
                Card information
                <div className="sample-card">
                  <div>
                    <FiCreditCard />
                    {cards[card]}
                    <b>VISA</b>
                  </div>
                  <div>
                    <span>12 / 34</span>
                    <span>
                      123 <small>CVC</small>
                    </span>
                  </div>
                </div>
              </div>
              <div className="payment-field">
                Name on card
                <div className="payment-value">{name}</div>
              </div>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button
                onClick={pay}
                className="pay-button"
                disabled={pending || status === 'loading'}
                aria-busy={pending}
              >
                {pending ? (
                  <>
                    <FiLoader className="animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    <FiLock /> Pay {total}
                  </>
                )}
              </button>
              <p className="payment-footnote">No real charge or payment details collected.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
