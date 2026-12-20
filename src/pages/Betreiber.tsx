import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useSitzung } from '../lib/sitzung';

/** Betreiber legt einen neuen Verein mit erstem Kassier, einem Lagerort und einem Bezugsort an. */
export default function Betreiber() {
  const { betreiber, zugaenge } = useSitzung();
  const nav = useNavigate();
  const [f, setF] = useState({
    id: '', name: '', kurz: '', farbe: '#E30613',
    kName: '', kVorname: '', kEmail: auth.currentUser?.email ?? '',
    lager: 'Lager', bezug: 'Kühlschrank'
  });
  const [fehler, setFehler] = useState('');
  if (!betreiber) return <div className="app"><div className="app-inhalt"><div className="hinweis">Nur für Betreiber.</div><Link to="/">Zurück</Link></div></div>;

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function anlegen(e: FormEvent) {
    e.preventDefault(); setFehler('');
    const vid = f.id.trim().toLowerCase();
    if (!/^[a-z0-9-]{2,30}$/.test(vid)) { setFehler('Kürzel für die Adresse: 2–30 Kleinbuchstaben, Ziffern oder Bindestriche.'); return; }
    const email = f.kEmail.trim().toLowerCase();
    const v = `vereine/${vid}`;
    const b = writeBatch(db);
    b.set(doc(db, v), { name: f.name.trim(), kurz: f.kurz.trim().toUpperCase(), farbe: f.farbe, schuldengrenze: 10000, stornoMinuten: 5, erstellt: serverTimestamp() });
    const mRef = doc(collection(db, `${v}/mitglieder`));
    b.set(mRef, { name: f.kName.trim(), vorname: f.kVorname.trim(), email, telefon: '', rolle: 'kassier', aktiv: true, referenz: `${f.kurz.trim().toUpperCase()}-001`, beitragsbefreit: false });
    b.set(doc(db, `${v}/zugang/${email}`), { email, mitgliedId: mRef.id, rolle: 'kassier' });
    const lRef = doc(collection(db, `${v}/lagerorte`));
    b.set(lRef, { name: f.lager.trim(), aktiv: true, konsum: true });
    b.set(doc(collection(db, `${v}/bezugsorte`)), { name: f.bezug.trim(), aktiv: true, lagerortId: lRef.id });
    try { await b.commit(); nav(`/v/${vid}/verwaltung/einstellungen`); }
    catch (err) { setFehler((err as Error).message); }
  }

  return (
    <div className="app">
      <form className="app-inhalt" onSubmit={anlegen}>
        <h1>Verein anlegen</h1>
        <p className="grau">Bestehende Vereine: {zugaenge.map((z) => z.vereinId).join(', ') || 'keine'}</p>
        <label className="feld">Kürzel für die Adresse (z. B. mfgo)<input required value={f.id} onChange={set('id')} /></label>
        <label className="feld">Vereinsname<input required value={f.name} onChange={set('name')} /></label>
        <div className="raster2">
          <label className="feld">Kurzname<input required maxLength={12} value={f.kurz} onChange={set('kurz')} /></label>
          <label className="feld">Primärfarbe<input type="color" value={f.farbe} onChange={set('farbe')} /></label>
        </div>
        <h2>Erster Kassier</h2>
        <div className="raster2">
          <label className="feld">Name<input required value={f.kName} onChange={set('kName')} /></label>
          <label className="feld">Vorname<input required value={f.kVorname} onChange={set('kVorname')} /></label>
        </div>
        <label className="feld">E-Mail<input type="email" required value={f.kEmail} onChange={set('kEmail')} /></label>
        <h2>Erster Lager- und Bezugsort</h2>
        <div className="raster2">
          <label className="feld">Lagerort<input required value={f.lager} onChange={set('lager')} /></label>
          <label className="feld">Bezugsort<input required value={f.bezug} onChange={set('bezug')} /></label>
        </div>
        {fehler && <div className="fehler">{fehler}</div>}
        <button className="knopf primaer voll">Verein anlegen</button>
        <Link className="knopf voll" to="/">Zurück</Link>
      </form>
    </div>
  );
}
