import { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { signOutAndClear } from '../lib/signOut';
import { auth } from '../lib/firebase';

export default function VerifyEmail() {
  const [info, setInfo] = useState('');
  const user = auth.currentUser!;
  async function check() {
    try { await user.reload(); } catch { setInfo('Keine Verbindung. Bitte prüfe den Empfang.'); return; }
    if (auth.currentUser?.emailVerified) {
      await auth.currentUser.getIdToken(true);
      window.location.reload();
    } else setInfo('Noch nicht bestätigt. Bitte klicke auf den Link in der E-Mail.');
  }
  return (
    <div className="app">
      <div className="app-content centered">
        <h1>E-Mail bestätigen</h1>
        <p>Wir haben dir an <b>{user.email}</b> einen Link geschickt. Klicke darauf und komme dann hierher zurück.</p>
        {info && <div className="notice">{info}</div>}
        <button className="btn primary full" onClick={check}>Ich habe bestätigt</button>
        <button className="btn full" onClick={() => sendEmailVerification(user).then(() => setInfo('E-Mail erneut gesendet.'), () => setInfo('Das hat nicht geklappt. Bitte warte einen Moment und versuche es nochmals.'))}>E-Mail nochmals senden</button>
        <button className="btn full" onClick={() => signOutAndClear()}>Abmelden</button>
      </div>
    </div>
  );
}
