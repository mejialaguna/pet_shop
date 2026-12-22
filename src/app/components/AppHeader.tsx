'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FiGrid, FiUser } from 'react-icons/fi';

import Brand from './Brand';

export default function AppHeader() {
  const path = usePathname();
  return (
    <header className="app-header">
      <Brand href="/app/dashboard" />
      <nav aria-label="PetCare">
        <Link href="/app/dashboard" aria-current={path === '/app/dashboard' ? 'page' : undefined}>
          <FiGrid /> Dashboard
        </Link>
        <Link href="/app/account" aria-current={path === '/app/account' ? 'page' : undefined}>
          <FiUser /> Account
        </Link>
      </nav>
    </header>
  );
}
