import Brand from './Brand';
import Portrait from './Portrait';

export default function AccessLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap access">
      <header>
        <Brand />
      </header>
      <main>
        <div className="access-copy">{children}</div>
        <Portrait />
      </main>
    </div>
  );
}
