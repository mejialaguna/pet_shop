import { FiCheckCircle, FiUser } from 'react-icons/fi';

import LogoutButton from '@/app/components/LogoutButton';
import { isLoggedIn } from '@/lib/actionsUtils';

export const metadata = { title: 'Account' };

export default async function Page() {
  const { user } = await isLoggedIn();
  return (
    <main className="account">
      <span className="avatar">
        <FiUser />
      </span>
      <h1>My account</h1>
      <dl>
        <dt>Name</dt>
        <dd>{user.name}</dd>
        <dt>Email address</dt>
        <dd>{user.email}</dd>
        <dt>PetCare plan</dt>
        <dd>
          <FiCheckCircle /> {user.demoAccess ? 'Demo access until logout' : 'Lifetime access'}
        </dd>
      </dl>
      <LogoutButton />
    </main>
  );
}
