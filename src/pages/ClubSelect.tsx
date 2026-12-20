import { Link, Navigate } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useSession } from '../lib/session';
import { useDocument } from '../lib/hooks';
import type { Club } from '../lib/types';

function ClubName({ clubId }: { clubId: string }) {
  const club = useDocument<Club>(`clubs/${clubId}`).data;
  return <>{club?.name ?? clubId}</>;
}

export default function ClubSelect() {
  const { accesses, loading, operator, user } = useSession();
  if (loading) return <div className="empty" style={{ paddingTop: 80 }}>Laden …</div>;
  if (accesses.length === 1 && !operator) return <Navigate to={`/c/${accesses[0].clubId}/capture`} replace />;
  return (
    <div className="app">
      <div className="app-content">
        <h1>Refill</h1>
        {accesses.length === 0 && (
          <div className="notice">
            Für <b>{user?.email}</b> ist noch kein Verein eingetragen. Bitte melde dich beim Kassier deines Vereins,
            damit er dich mit dieser E-Mail-Adresse erfasst.
          </div>
        )}
        {accesses.map((a) => (
          <Link key={a.clubId} className="btn full" to={`/c/${a.clubId}/capture`}><ClubName clubId={a.clubId} /></Link>
        ))}
        {operator && <Link className="btn full" to="/operator">Vereine verwalten (Betreiber)</Link>}
        <button className="btn full" onClick={() => signOut(auth)}>Abmelden</button>
      </div>
    </div>
  );
}
