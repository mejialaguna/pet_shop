'use client';

import Link from 'next/link';
import { useState } from 'react';
import { FiMenu, FiX } from 'react-icons/fi';

import Brand from '../components/Brand';

export default function Navigation() {
  const [open, setOpen] = useState(false);
  return (
    <header
      className="site-header wrap"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
    >
      <Brand />
      <nav
        aria-label="Main"
        className={open ? 'open' : ''}
        id="main-navigation"
        onClick={() => setOpen(false)}
      >
        <a href="#features">Features</a>
        <a href="#demo">How it works</a>
        <a href="#faq">FAQs</a>
      </nav>
      <div className="header-actions">
        <Link className="login-link" href="/login">
          Log in
        </Link>
        <Link className="btn dark" href="/signup">
          Get started
        </Link>
        <button
          className="menu-button"
          aria-controls="main-navigation"
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen(!open)}
        >
          {open ? <FiX /> : <FiMenu />}
        </button>
      </div>
    </header>
  );
}
