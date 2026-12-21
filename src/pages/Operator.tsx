import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useSession } from '../lib/session';
import { cleanText, isValidEmail, normalizeEmail } from '../lib/text';

export default function Operator() {
  const { operator, accesses } = useSession();
  const navigate = useNavigate();
  const [f, setF] = useState({
    id: '', name: '', shortName: '', color: '#E30613',
    lastName: '', firstName: '', email: auth.currentUser?.email ?? '',
    storage: 'Lager', pickup: 'Kühlschrank'
  });
  const [error, setError] = useState('');
  if (!operator) return <div className="app"><div className="app-content"><div className="notice">Nur für Betreiber.</div><Link to="/">Zurück</Link></div></div>;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function create(e: FormEvent) {
    e.preventDefault(); setError('');
    const clubId = cleanText(f.id).toLowerCase();
    if (!/^[a-z0-9-]{2,30}$/.test(clubId)) { setError('Kürzel für die Adresse: 2–30 Kleinbuchstaben, Ziffern oder Bindestriche.'); return; }
    const email = normalizeEmail(f.email);
    if (!isValidEmail(email)) { setError('Bitte eine gültige E-Mail-Adresse angeben.'); return; }
    const shortName = cleanText(f.shortName).toLocaleUpperCase('de-CH');
    const base = `clubs/${clubId}`;
    const batch = writeBatch(db);
    batch.set(doc(db, base), { name: cleanText(f.name), shortName, color: f.color, debtLimit: 10000, undoMinutes: 5, createdAt: serverTimestamp() });
    const memberRef = doc(collection(db, `${base}/members`));
    batch.set(memberRef, { lastName: cleanText(f.lastName), firstName: cleanText(f.firstName), email, phone: '', role: 'treasurer', active: true, reference: `${shortName}-001`, feeExempt: false });
    batch.set(doc(db, `${base}/access/${email}`), { email, memberId: memberRef.id, role: 'treasurer' });
    const storageRef = doc(collection(db, `${base}/storageLocations`));
    batch.set(storageRef, { name: cleanText(f.storage), active: true });
    batch.set(doc(collection(db, `${base}/pickupLocations`)), { name: cleanText(f.pickup), active: true, storageLocationId: storageRef.id });
    try { await batch.commit(); navigate(`/c/${clubId}/admin/settings`); }
    catch (err) { setError((err as Error).message); }
  }

  return (
    <div className="app">
      <form className="app-content" onSubmit={create}>
        <h1>Verein anlegen</h1>
        <p className="muted">Bestehende Vereine: {accesses.map((a) => a.clubId).join(', ') || 'keine'}</p>
        <label className="field">Kürzel für die Adresse (z. B. mfgo)<input required value={f.id} onChange={set('id')} /></label>
        <label className="field">Vereinsname<input required value={f.name} onChange={set('name')} /></label>
        <div className="grid2">
          <label className="field">Kurzname<input required maxLength={12} value={f.shortName} onChange={set('shortName')} /></label>
          <label className="field">Primärfarbe<input type="color" value={f.color} onChange={set('color')} /></label>
        </div>
        <h2>Erster Kassier</h2>
        <div className="grid2">
          <label className="field">Name<input required value={f.lastName} onChange={set('lastName')} /></label>
          <label className="field">Vorname<input required value={f.firstName} onChange={set('firstName')} /></label>
        </div>
        <label className="field">E-Mail<input type="email" required value={f.email} onChange={set('email')} /></label>
        <h2>Erster Lager- und Bezugsort</h2>
        <div className="grid2">
          <label className="field">Lagerort<input required value={f.storage} onChange={set('storage')} /></label>
          <label className="field">Bezugsort<input required value={f.pickup} onChange={set('pickup')} /></label>
        </div>
        {error && <div className="error">{error}</div>}
        <button className="btn primary full">Verein anlegen</button>
        <Link className="btn full" to="/">Zurück</Link>
      </form>
    </div>
  );
}
