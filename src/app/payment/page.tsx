import AccessLayout from '@/app/components/AccessLayout';
import LogoutButton from '@/app/components/LogoutButton';
import { isLoggedIn } from '@/lib/actionsUtils';
import { demoCheckoutEnabled } from '@/lib/checkout';

import Checkout from './Checkout';
import DemoCheckout from './DemoCheckout';

import './checkout.css';

export const metadata = { title: 'Lifetime access' };

interface PageProps {
  searchParams: { success?: string; cancelled?: string; checkout?: string };
}

export default async function Page({ searchParams }: PageProps) {
  if (demoCheckoutEnabled && searchParams.checkout === 'demo') {
    const { user } = await isLoggedIn();
    return <DemoCheckout email={user.email ?? ''} name={user.name ?? 'PetCare guest'} />;
  }
  return (
    <AccessLayout>
      <Checkout
        demo={demoCheckoutEnabled}
        returning={searchParams.success === 'true'}
        cancelled={searchParams.cancelled === 'true'}
      />
      <LogoutButton />
    </AccessLayout>
  );
}
