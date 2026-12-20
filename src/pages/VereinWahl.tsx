import { Link, Navigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useSitzung } from '../lib/sitzung';
import { useDokument } from '../lib/hooks';
import type { Verein } from '../lib/types';

function Name({ vid }: { vid: string }) {
  const v = useDokument<Verein>(`vereine/${vid}`).daten;
  return <>{v?.name ?? vid}</>;
}

export default function VereinWahl() {
  const { zugaenge, laedt, betreiber, user } = useSitzung();
  if (laedt) return <div className="leer" style={{ paddingTop: 80 }}>Laden …</div>;
  if (zugaenge.length === 1 && !betreiber) return <Navigate to={`/v/${zugaenge[0].vereinId}/erfassen`} replace />;
  return (
    <div className="app">
      <div className="app-inhalt">
        <h1>Refill</h1>
        {zugaenge.length === 0 && (
          <div className="hinweis">
            Für <b>{user?.email}</b> ist noch kein Verein eingetragen. Bitte melde dich beim Kassier deines Vereins,
            damit er dich mit dieser E-Mail-Adresse erfasst.
          </div>
        )}
        {zugaenge.map((z) => (
          <Link key={z.vereinId} className="knopf voll" to={`/v/${z.vereinId}/erfassen`}><Name vid={z.vereinId} /></Link>
        ))}
        {betreiber && <Link className="knopf voll" to="/betreiber">Vereine verwalten (Betreiber)</Link>}
        <button className="knopf voll" onClick={() => signOut(auth)}>Abmelden</button>
      </div>
    </div>
  );
}
