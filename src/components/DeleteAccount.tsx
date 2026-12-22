import { useState } from 'react';
import { deleteUser, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { ActionError, removeOwnAccess } from '../lib/actions';
import { auth, db } from '../lib/firebase';
import { chf } from '../lib/format';
import { useSession } from '../lib/session';
import { clearLocalData } from '../lib/signOut';
import { useSubmit } from '../lib/submit';
import { normalizeEmail } from '../lib/text';

export function DeleteAccount({ openAmount }: { openAmount: number }) {
  const { accesses, operator } = useSession();
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit();
  const hasOffice = operator || accesses.some((a) => a.access.role === 'treasurer' || a.access.role === 'auditor');

  async function remove() {
    const user = auth.currentUser!;
    const email = normalizeEmail(user.email!);
    const ok = await submit(async () => {
      try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, password)); }
      catch (e) {
        const code = (e as { code?: string }).code;
        throw new ActionError(code === 'auth/too-many-requests' ? 'Zu viele Versuche. Bitte warte einen Moment.'
          : code === 'auth/network-request-failed' ? 'Keine Verbindung. Bitte prüfe den Empfang.' : 'Das Passwort stimmt nicht.');
      }
      await removeOwnAccess(db, email, accesses.map((a) => ({ clubId: a.clubId, memberId: a.access.memberId })));
      await deleteUser(user);
      await clearLocalData();
    });
    if (ok) window.location.replace('/');
  }

  return (
    <details>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Konto löschen</summary>
      <div className="stack" style={{ marginTop: 10 }}>
        {hasOffice ? (
          <div className="notice">Als Kassier, Revisor oder Betreiber kannst du dein Konto nicht selbst löschen. Gib zuerst die Aufgabe ab, sonst hat niemand mehr Zugang.</div>
        ) : (
          <>
            <div className="text-small">
              Dein Login, deine E-Mail-Adresse und deine Telefonnummer werden gelöscht. Dein Name und deine Buchungen bleiben für die Abrechnung beim Verein.
              Das lässt sich nicht rückgängig machen.
            </div>
            {openAmount > 0 && <div className="notice">Dein offener Betrag von CHF {chf(openAmount)} bleibt geschuldet.</div>}
            <label className="field">Passwort zur Bestätigung<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {error && <div className="error">{error}</div>}
            <button className="btn" disabled={busy || !password} onClick={remove}>{busy ? 'Wird gelöscht …' : 'Konto endgültig löschen'}</button>
          </>
        )}
      </div>
    </details>
  );
}
