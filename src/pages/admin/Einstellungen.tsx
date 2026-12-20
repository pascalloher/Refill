import { useEffect, useState } from 'react';
import { collection, doc, setDoc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import QRCode from 'qrcode';
import { db, storage } from '../../lib/firebase';
import { useVerein } from '../../lib/sitzung';
import { chf, zuRappen } from '../../lib/format';
import type { Bezugsort, Lagerort } from '../../lib/types';
import { kontrastZuWeiss, Logo, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const FARBEN = ['#E30613', '#1D4F86', '#1F6B3A', '#141414', '#6B3FA0', '#B34700'];

export default function Einstellungen() {
  return (
    <>
      <div className="seitenkopf"><div><h1>Einstellungen</h1><div className="grau">Verein, Lager- und Bezugsorte</div></div></div>
      <div className="spalten">
        <Profil />
        <Orte />
      </div>
    </>
  );
}

function Profil() {
  const { verein, vid } = useVerein();
  const d = useDaten();
  const [f, setF] = useState({ name: verein.name, kurz: verein.kurz, farbe: verein.farbe, twint: verein.twint ?? '', grenze: chf(verein.schuldengrenze ?? 0) });
  const [info, setInfo] = useState('');
  const [fehler, setFehler] = useState('');
  const kontrast = /^#[0-9a-f]{6}$/i.test(f.farbe) ? kontrastZuWeiss(f.farbe) : 0;

  async function speichern() {
    setInfo(''); setFehler('');
    const g = zuRappen(f.grenze);
    if (!f.name.trim() || !f.kurz.trim() || g === null || !/^#[0-9a-f]{6}$/i.test(f.farbe)) { setFehler('Name, Kurzname, Farbe (#RRGGBB) und Schuldengrenze prüfen.'); return; }
    try {
      await updateDoc(doc(db, `vereine/${vid}`), { name: f.name.trim(), kurz: f.kurz.trim().toUpperCase(), farbe: f.farbe, twint: f.twint.trim(), schuldengrenze: g });
      setInfo('Gespeichert.');
    } catch (e) { setFehler((e as Error).message); }
  }
  async function logo(file: File) {
    if (file.size > 2_000_000) { setFehler('Das Logo darf höchstens 2 MB gross sein.'); return; }
    const pfad = `vereine/${vid}/logo/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
    try { await uploadBytes(ref(storage, pfad), file); await updateDoc(doc(db, `vereine/${vid}`), { logoPfad: pfad }); setInfo('Logo gespeichert.'); }
    catch (e) { setFehler((e as Error).message); }
  }
  const ro = !d.kannAendern;
  return (
    <section className="karte stapel">
      <h2>Vereinsprofil</h2>
      <div className="reihe" style={{ gap: 16 }}>
        <Logo verein={verein} gross />
        {!ro && <label className="knopf klein">Logo hochladen<input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && logo(e.target.files[0])} /></label>}
      </div>
      <label className="feld">Vereinsname<input disabled={ro} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <div className="raster2">
        <label className="feld">Kurzname<input disabled={ro} maxLength={12} value={f.kurz} onChange={(e) => setF({ ...f, kurz: e.target.value })} /></label>
        <label className="feld">Schuldengrenze CHF<input disabled={ro} inputMode="decimal" value={f.grenze} onChange={(e) => setF({ ...f, grenze: e.target.value })} /></label>
      </div>
      <label className="feld">TWINT-Nummer für Zahlungen<input disabled={ro} value={f.twint} onChange={(e) => setF({ ...f, twint: e.target.value })} /></label>
      <div className="feld"><span>Primärfarbe</span>
        <div className="reihe">
          {FARBEN.map((c) => (
            <button key={c} disabled={ro} aria-label={`Farbe ${c}`} onClick={() => setF({ ...f, farbe: c })}
              style={{ width: 40, height: 40, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', boxShadow: f.farbe.toLowerCase() === c.toLowerCase() ? '0 0 0 3px #fff, 0 0 0 5px #141414' : 'none' }} />
          ))}
          <input disabled={ro} className="eingabe" style={{ width: 120 }} aria-label="Farbe als Hex" value={f.farbe} onChange={(e) => setF({ ...f, farbe: e.target.value })} />
        </div>
      </div>
      {kontrast > 0 && (kontrast >= 4.5
        ? <span className="badge gruen">Kontrast {kontrast.toFixed(1)} : 1 · gut lesbar</span>
        : <span className="badge rot">Kontrast {kontrast.toFixed(1)} : 1 · zu hell für weisse Schrift</span>)}
      {fehler && <div className="fehler">{fehler}</div>}
      {info && <div className="hinweis">{info}</div>}
      {!ro && <button className="knopf primaer" onClick={speichern}>Speichern</button>}
    </section>
  );
}

function Orte() {
  const d = useDaten();
  const { vid, verein } = useVerein();
  const [fehler, setFehler] = useState('');
  const [neuL, setNeuL] = useState('');
  const [neuB, setNeuB] = useState({ name: '', lagerortId: '' });
  const ro = !d.kannAendern;
  const aktiveL = d.lagerorte.filter((l) => l.aktiv);

  const speichernL = (l: Lagerort) => { const { id, ...r } = l; return setDoc(doc(db, `${d.pfad}/lagerorte/${id}`), r).catch((e) => setFehler(e.message)); };
  const speichernB = (b: Bezugsort) => { const { id, ...r } = b; return setDoc(doc(db, `${d.pfad}/bezugsorte/${id}`), r).catch((e) => setFehler(e.message)); };

  async function qrDrucken(b: Bezugsort) {
    const url = `${window.location.origin}/q/${vid}/${b.id}`;
    const bild = await QRCode.toDataURL(url, { width: 600, margin: 1 });
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<!doctype html><html lang="de-CH"><head><title>QR ${b.name}</title><style>
      body{font-family:system-ui,sans-serif;text-align:center;padding:40px}h1{font-size:40px;margin:0 0 8px}
      .k{display:inline-block;border:3px solid ${verein.farbe};border-radius:32px;padding:32px 40px}img{width:320px;height:320px}
      p{font-size:20px;margin:8px 0}</style></head><body><div class="k"><h1>${verein.kurz} · ${b.name}</h1>
      <img src="${bild}" alt="QR-Code"><p><b>Getränk genommen?</b></p><p>QR-Code scannen und in Refill erfassen.</p></div>
      <script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }

  return (
    <div className="stapel">
      <section className="karte stapel">
        <h2>Lagerorte</h2>
        <div className="grau klein">Hier liegt die Ware und wird gezählt. Mit nur einem Lagerort gibt es keine Umlagerungen.</div>
        <Tabelle kopf={['Lagerort', 'Aktiv']}>
          {d.lagerorte.map((l) => (
            <tr key={l.id}>
              <td><input className="eingabe" disabled={ro} defaultValue={l.name} aria-label="Name des Lagerorts" onBlur={(e) => e.target.value.trim() && e.target.value !== l.name && speichernL({ ...l, name: e.target.value.trim() })} /></td>
              <td><input type="checkbox" disabled={ro} checked={l.aktiv} aria-label={`${l.name} aktiv`} style={{ width: 22, height: 22 }} onChange={(e) => speichernL({ ...l, aktiv: e.target.checked })} /></td>
            </tr>
          ))}
        </Tabelle>
        {!ro && (
          <div className="reihe">
            <input className="eingabe" style={{ flex: 1 }} placeholder="Neuer Lagerort" aria-label="Neuer Lagerort" value={neuL} onChange={(e) => setNeuL(e.target.value)} />
            <button className="knopf" disabled={!neuL.trim()} onClick={() => { speichernL({ id: doc(collection(db, `${d.pfad}/lagerorte`)).id, name: neuL.trim(), aktiv: true, konsum: true }); setNeuL(''); }}>Hinzufügen</button>
          </div>
        )}
      </section>
      <section className="karte stapel">
        <h2>Bezugsorte</h2>
        <div className="grau klein">Hier erfassen die Mitglieder. Jeder Bezugsort hat einen QR-Code und bucht aus einem Lagerort ab. Mit nur einem Bezugsort entfällt die Ortswahl in der App.</div>
        <Tabelle kopf={['Bezugsort', 'Bucht ab aus', 'Aktiv', '']}>
          {d.bezugsorte.map((b) => (
            <tr key={b.id}>
              <td><input className="eingabe" disabled={ro} defaultValue={b.name} aria-label="Name des Bezugsorts" onBlur={(e) => e.target.value.trim() && e.target.value !== b.name && speichernB({ ...b, name: e.target.value.trim() })} /></td>
              <td>
                <select className="eingabe" disabled={ro || aktiveL.length < 2} value={b.lagerortId} aria-label={`Lagerort für ${b.name}`} onChange={(e) => speichernB({ ...b, lagerortId: e.target.value })}>
                  {d.lagerorte.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
              </td>
              <td><input type="checkbox" disabled={ro} checked={b.aktiv} aria-label={`${b.name} aktiv`} style={{ width: 22, height: 22 }} onChange={(e) => speichernB({ ...b, aktiv: e.target.checked })} /></td>
              <td><QrKnopf b={b} drucken={() => qrDrucken(b)} /></td>
            </tr>
          ))}
        </Tabelle>
        {!ro && (
          <div className="reihe">
            <input className="eingabe" style={{ flex: '1 1 160px' }} placeholder="Neuer Bezugsort" aria-label="Neuer Bezugsort" value={neuB.name} onChange={(e) => setNeuB({ ...neuB, name: e.target.value })} />
            {aktiveL.length > 1 && (
              <select className="eingabe" style={{ flex: '1 1 160px' }} aria-label="Lagerort des neuen Bezugsorts" value={neuB.lagerortId || aktiveL[0]?.id} onChange={(e) => setNeuB({ ...neuB, lagerortId: e.target.value })}>
                {aktiveL.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            )}
            <button className="knopf" disabled={!neuB.name.trim() || !aktiveL.length} onClick={() => {
              speichernB({ id: doc(collection(db, `${d.pfad}/bezugsorte`)).id, name: neuB.name.trim(), aktiv: true, lagerortId: neuB.lagerortId || aktiveL[0].id });
              setNeuB({ name: '', lagerortId: '' });
            }}>Hinzufügen</button>
          </div>
        )}
        {fehler && <div className="fehler">{fehler}</div>}
      </section>
    </div>
  );
}

function QrKnopf({ b, drucken }: { b: Bezugsort; drucken: () => void }) {
  const [bild, setBild] = useState('');
  const { vid } = useVerein();
  useEffect(() => { QRCode.toDataURL(`${window.location.origin}/q/${vid}/${b.id}`, { width: 120, margin: 0 }).then(setBild); }, [b.id, vid]);
  return (
    <div className="reihe" style={{ flexWrap: 'nowrap' }}>
      {bild && <img src={bild} alt={`QR-Code ${b.name}`} width={44} height={44} />}
      <button className="knopf klein" onClick={drucken}>QR-Schild</button>
    </div>
  );
}
