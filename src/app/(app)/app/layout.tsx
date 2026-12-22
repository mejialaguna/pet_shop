import AppHeader from '@/app/components/AppHeader';
import { isLoggedIn } from '@/lib/actionsUtils';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await isLoggedIn();
  return (
    <div className="wrap workspace">
      <AppHeader />
      {children}
      <footer>© {new Date().getFullYear()} PetCare · JLML</footer>
    </div>
  );
}
