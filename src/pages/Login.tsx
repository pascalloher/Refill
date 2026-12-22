import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword
} from 'firebase/auth';
import { VersionInfo } from '../components/VersionInfo';
import { auth } from '../lib/firebase';
import { MIN_PASSWORD_LENGTH } from '../lib/limits';
import { normalizeEmail } from '../lib/text';

type Mode = 'signIn' | 'signUp' | 'reset';

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/invalid-email': 'Diese E-Mail-Adresse ist ungültig.',
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.',
  'auth/weak-password': `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`,
  'auth/password-does-not-meet-requirements': `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`,
  'auth/too-many-requests': 'Zu viele Versuche. Bitte warte einen Moment.',
  'auth/network-request-failed': 'Keine Verbindung. Bitte prüfe den Empfang.'
};

export default function Login() {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    try {
      const mail = normalizeEmail(email);
      if (mode === 'signIn') await signInWithEmailAndPassword(auth, mail, password);
      else if (mode === 'signUp') {
        if (password.length < MIN_PASSWORD_LENGTH) throw { code: 'auth/weak-password' };
        const cred = await createUserWithEmailAndPassword(auth, mail, password);
        await sendEmailVerification(cred.user);
      } else {
        await sendPasswordResetEmail(auth, mail);
        setInfo('Wir haben dir eine E-Mail zum Zurücksetzen geschickt.');
      }
    } catch (err) {
      setError(MESSAGES[(err as { code?: string }).code ?? ''] ?? 'Das hat nicht geklappt. Bitte versuche es nochmals.');
    } finally { setBusy(false); }
  }

  return (
    <div className="app">
      <form className="app-content centered" onSubmit={submit}>
        <div className="header"><div className="logo" style={{ background: 'var(--dark)' }}>R</div><h1>Refill</h1></div>
        <p className="muted" style={{ margin: 0 }}>
          {mode === 'signIn' && 'Melde dich mit der E-Mail-Adresse an, die dein Verein von dir hat.'}
          {mode === 'signUp' && 'Erstelle dein Konto mit der E-Mail-Adresse, die dein Verein von dir hat.'}
          {mode === 'reset' && 'Wir schicken dir einen Link, um ein neues Passwort zu setzen.'}
        </p>
        <label className="field">E-Mail
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label className="field">Passwort
            <input type="password" required minLength={mode === 'signUp' ? MIN_PASSWORD_LENGTH : undefined}
              autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
              value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {error && <div className="error">{error}</div>}
        {info && <div className="notice">{info}</div>}
        <button className="btn primary full" disabled={busy}>
          {mode === 'signIn' ? 'Anmelden' : mode === 'signUp' ? 'Konto erstellen' : 'Link senden'}
        </button>
        <div className="row between">
          {mode !== 'signIn'
            ? <button type="button" className="btn small" onClick={() => setMode('signIn')}>Zur Anmeldung</button>
            : <button type="button" className="btn small" onClick={() => setMode('signUp')}>Konto erstellen</button>}
          {mode !== 'reset' && <button type="button" className="btn small" onClick={() => setMode('reset')}>Passwort vergessen</button>}
        </div>
      </form>
      <div style={{ padding: '0 20px 20px', textAlign: 'center' }}><Link to="/privacy">Datenschutz</Link><VersionInfo /></div>
    </div>
  );
}
