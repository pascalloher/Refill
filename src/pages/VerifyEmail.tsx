import { useState } from 'react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';

export default function VerifyEmail() {
  const [info, setInfo] = useState('');
  const user = auth.currentUser!;
  async function check() {
    await user.reload();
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
        <button className="btn full" onClick={() => sendEmailVerification(user).then(() => setInfo('E-Mail erneut gesendet.'))}>E-Mail nochmals senden</button>
        <button className="btn full" onClick={() => signOut(auth)}>Abmelden</button>
      </div>
    </div>
  );
}
