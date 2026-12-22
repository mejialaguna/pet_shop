import { changeVisit, getPets, petHistory, savePet } from '@/actions/pets';
import Dashboard from '@/app/components/Dashboard';

export const metadata = { title: 'Dashboard' };

export default async function Page() {
  return (
    <main>
      <Dashboard pets={await getPets()} save={savePet} visit={changeVisit} loadHistory={petHistory} />
    </main>
  );
}
