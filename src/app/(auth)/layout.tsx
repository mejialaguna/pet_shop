import AccessLayout from '../components/AccessLayout';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AccessLayout>{children}</AccessLayout>;
}
