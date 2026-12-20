import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword
} from 'firebase/auth';
import { auth } from '../lib/firebase';

type Modus = 'anmelden' | 'registrieren' | 'vergessen';

const meldung = (code: string) => ({
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.',
  'auth/weak-password': 'Das Passwort braucht mindestens 8 Zeichen.',
  'auth/too-many-requests': 'Zu viele Versuche. Bitte warte einen Moment.',
  'auth/network-request-failed': 'Keine Verbindung. Bitte prüfe den Empfang.'
} as Record<string, string>)[code] ?? 'Das hat nicht geklappt. Bitte versuche es nochmals.';

export default function Login() {
  const [modus, setModus] = useState<Modus>('anmelden');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [fehler, setFehler] = useState('');
  const [info, setInfo] = useState('');
  const [laeuft, setLaeuft] = useState(false);

  async function senden(e: FormEvent) {
    e.preventDefault();
    setFehler(''); setInfo(''); setLaeuft(true);
    try {
      const mail = email.trim().toLowerCase();
      if (modus === 'anmelden') await signInWithEmailAndPassword(auth, mail, pw);
      else if (modus === 'registrieren') {
        if (pw.length < 8) throw { code: 'auth/weak-password' };
        const c = await createUserWithEmailAndPassword(auth, mail, pw);
        await sendEmailVerification(c.user);
      } else {
        await sendPasswordResetEmail(auth, mail);
        setInfo('Wir haben dir eine E-Mail zum Zurücksetzen geschickt.');
      }
    } catch (err) {
      setFehler(meldung((err as { code?: string }).code ?? ''));
    } finally { setLaeuft(false); }
  }

  return (
    <div className="app">
      <form className="app-inhalt" onSubmit={senden} style={{ justifyContent: 'center', paddingBottom: 40 }}>
        <div className="kopf"><div className="logo" style={{ background: 'var(--dunkel)' }}>R</div><h1>Refill</h1></div>
        <p className="grau" style={{ margin: 0 }}>
          {modus === 'anmelden' && 'Melde dich mit der E-Mail-Adresse an, die dein Verein von dir hat.'}
          {modus === 'registrieren' && 'Erstelle dein Konto mit der E-Mail-Adresse, die dein Verein von dir hat.'}
          {modus === 'vergessen' && 'Wir schicken dir einen Link, um ein neues Passwort zu setzen.'}
        </p>
        <label className="feld">E-Mail
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {modus !== 'vergessen' && (
          <label className="feld">Passwort
            <input type="password" required minLength={modus === 'registrieren' ? 8 : undefined}
              autoComplete={modus === 'registrieren' ? 'new-password' : 'current-password'}
              value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
        )}
        {fehler && <div className="fehler">{fehler}</div>}
        {info && <div className="hinweis">{info}</div>}
        <button className="knopf primaer voll" disabled={laeuft}>
          {modus === 'anmelden' ? 'Anmelden' : modus === 'registrieren' ? 'Konto erstellen' : 'Link senden'}
        </button>
        <div className="reihe" style={{ justifyContent: 'space-between' }}>
          {modus !== 'anmelden'
            ? <button type="button" className="knopf klein" onClick={() => setModus('anmelden')}>Zur Anmeldung</button>
            : <button type="button" className="knopf klein" onClick={() => setModus('registrieren')}>Konto erstellen</button>}
          {modus !== 'vergessen' && <button type="button" className="knopf klein" onClick={() => setModus('vergessen')}>Passwort vergessen</button>}
        </div>
      </form>
    </div>
  );
}
