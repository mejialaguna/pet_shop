import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { SessionProvider } from 'next-auth/react';

import './styles/globals.css';
import './styles/workspace.css';
import './styles/assistant.css';

const inter = localFont({ src: './styles/inter-latin.woff2', weight: '100 900', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'PetCare | Pet daycare management', template: '%s | PetCare' },
  description: 'Manage pet check-ins, owner details and daily care notes in one place with PetCare.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
