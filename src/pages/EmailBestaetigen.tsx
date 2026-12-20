import { useState } from 'react';
import { sendEmailVerification, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';

export default function EmailBestaetigen() {
  const [info, setInfo] = useState('');
  const user = auth.currentUser!;
  async function pruefen() {
    await user.reload();
    if (auth.currentUser?.emailVerified) {
      await auth.currentUser.getIdToken(true); // neues Token mit email_verified
      window.location.reload();
    } else setInfo('Noch nicht bestätigt. Bitte klicke auf den Link in der E-Mail.');
  }
  return (
    <div className="app">
      <div className="app-inhalt" style={{ justifyContent: 'center' }}>
        <h1>E-Mail bestätigen</h1>
        <p>Wir haben dir an <b>{user.email}</b> einen Link geschickt. Klicke darauf und komme dann hierher zurück.</p>
        {info && <div className="hinweis">{info}</div>}
        <button className="knopf primaer voll" onClick={pruefen}>Ich habe bestätigt</button>
        <button className="knopf voll" onClick={() => sendEmailVerification(user).then(() => setInfo('E-Mail erneut gesendet.'))}>E-Mail nochmals senden</button>
        <button className="knopf voll" onClick={() => signOut(auth)}>Abmelden</button>
      </div>
    </div>
  );
}
