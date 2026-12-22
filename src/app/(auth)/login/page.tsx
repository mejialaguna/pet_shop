import AuthForm from '../AuthForm';

export const metadata = { title: 'Log in' };

export default function Page({ searchParams }: { searchParams: { callbackUrl?: string } }) {
  return <AuthForm callbackUrl={searchParams.callbackUrl} />;
}
