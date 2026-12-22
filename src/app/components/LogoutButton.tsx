'use client';

import { FiLogOut } from 'react-icons/fi';

import { Logout } from '@/actions/user/logout';

export default function LogoutButton() {
  return (
    <form action={Logout}>
      <button className="btn bordered" type="submit">
        <FiLogOut />
        Log out
      </button>
    </form>
  );
}
