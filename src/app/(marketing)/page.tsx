import Link from 'next/link';
import { FiArrowRight, FiPlus } from 'react-icons/fi';
import { PiPlayFill } from 'react-icons/pi';

import Demo from './Demo';
import Features from './Features';
import Navigation from './Navigation';
import Brand from '../components/Brand';
import Portrait from '../components/Portrait';

const questions = [
  [
    'Who is PetCare for?',
    'PetCare helps daycare staff and independent pet sitters manage the pets currently in their care.',
  ],
  [
    'How does lifetime access work?',
    'Create an account, then review the one-time price at Stripe checkout. There are no monthly fees.',
  ],
  [
    'What happens when I check out a pet?',
    'Checkout ends the visit. Find returning guests under All pets, with their notes and visit history intact.',
  ],
  [
    'Can I use PetCare on my phone?',
    'Yes. You can check pets in, find owners, and update care notes in your mobile browser.',
  ],
];

export default function Page() {
  return (
    <>
      <Navigation />
      <main className="wrap">
        <section className="hero">
          <div className="hero-copy">
            <h1>
              Pet daycare,
              <br />
              made{' '}
              <span>
                simple.
                <svg viewBox="0 0 300 24" fill="none" aria-hidden="true">
                  <path d="M4 18Q127 -4 294 13Q299 14 296 18Q154 8 8 23Q0 24 4 18" fill="currentColor" />
                </svg>
              </span>
            </h1>
            <p>
              Manage check-ins, pet profiles, and care notes in one place. Spend less time on paperwork and
              more time with pets.
            </p>
            <div className="hero-actions">
              <Link className="btn" href="/signup">
                Get started <FiArrowRight />
              </Link>
              <a className="demo-link" href="#demo">
                <span>
                  <PiPlayFill />
                </span>
                Try live demo
              </a>
            </div>
          </div>
          <Portrait showStatus />
        </section>
        <Features />
        <section className="demo" id="demo">
          <h2 className="section-title">How it works</h2>
          <p>Try checking in a pet or editing Milo’s notes. This demo resets when you refresh.</p>
          <Demo />
        </section>
        <section id="faq" className="faq">
          <h2 className="section-title">Frequently asked questions</h2>
          <div>
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  {question}
                  <FiPlus />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="closing">
          <h2 className="section-title">Ready for your first check-in?</h2>
          <Link href="/signup" className="btn dark">
            Get started <FiArrowRight />
          </Link>
        </section>
      </main>
      <footer className="wrap site-footer">
        <Brand />
        <a href="#features">Features</a>
        <a href="#demo">How it works</a>
        <a href="#faq">FAQs</a>
        <Link href="/login">Log in</Link>
      </footer>
    </>
  );
}
