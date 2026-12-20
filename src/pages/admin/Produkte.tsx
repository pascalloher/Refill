import { useState } from 'react';
import { collection, doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, zuRappen } from '../../lib/format';
import type { Produkt } from '../../lib/types';
import { Dialog, Flasche, hell, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const FARBEN = ['#7A4A12', '#8A6A10', '#2B6CB0', '#C8102E', '#9E0B0F', '#141414', '#B08900', '#D9682A', '#1F6B3A', '#6B3FA0'];

export default function Produkte() {
  const d = useDaten();
  const [offen, setOffen] = useState<Produkt | null>(null);
  const neu = (): Produkt => ({ id: doc(collection(db, `${d.pfad}/produkte`)).id, name: '', kategorie: 'Mineral', preis: 170, farbe: FARBEN[2], aktiv: true, sortierung: d.produkte.length + 1, einheit: 'Flasche', mindestbestand: {} });
  return (
    <>
      <div className="seitenkopf">
        <div><h1>Produkte & Preise</h1><div className="grau">Sortiment, Verkaufspreis und Mindestbestand</div></div>
        {d.kannAendern && <button className="knopf primaer" onClick={() => setOffen(neu())}>Produkt hinzufügen</button>}
      </div>
      <section className="karte">
        <Tabelle kopf={['', 'Produkt', 'Kategorie', 'Preis CHF', 'Aktiv']} rechts={[3]} opt={[2]}>
          {d.produkte.map((p) => (
            <tr key={p.id} className="klickbar" onClick={() => setOffen(p)}>
              <td style={{ width: 44 }}><div style={{ width: 32, height: 40, borderRadius: 8, background: hell(p.farbe), display: 'flex', justifyContent: 'center', overflow: 'hidden' }}><div style={{ transform: 'scale(.4)', transformOrigin: 'top' }}><Flasche farbe={p.farbe} /></div></div></td>
              <td><b>{p.name}</b></td>
              <td className="opt">{p.kategorie}</td>
              <td className="rechts num">{chf(p.preis)}</td>
              <td>{p.aktiv ? <span className="badge gruen">aktiv</span> : <span className="badge">inaktiv</span>}</td>
            </tr>
          ))}
        </Tabelle>
        {d.produkte.length === 0 && <div className="leer">Noch keine Produkte. Lege zuerst das Sortiment an.</div>}
      </section>
      {offen && <ProduktDialog start={offen} schliessen={() => setOffen(null)} />}
    </>
  );
}

function ProduktDialog({ start, schliessen }: { start: Produkt; schliessen: () => void }) {
  const d = useDaten();
  const [p, setP] = useState(start);
  const [preis, setPreis] = useState(chf(start.preis));
  const [fehler, setFehler] = useState('');
  const orte = d.lagerorte.filter((l) => l.aktiv);
  const kategorien = Array.from(new Set(['Bier/Saft', 'Mineral', ...d.produkte.map((x) => x.kategorie)]));
  async function speichern() {
    const r = zuRappen(preis);
    if (!p.name.trim() || r === null || r < 0) { setFehler('Name und gültigen Preis angeben.'); return; }
    const { id, ...rest } = { ...p, name: p.name.trim(), preis: r };
    try { await setDoc(doc(db, `${d.pfad}/produkte/${id}`), rest); schliessen(); } catch (e) { setFehler((e as Error).message); }
  }
  const ro = !d.kannAendern;
  return (
    <Dialog titel={start.name || 'Produkt hinzufügen'} schliessen={schliessen}>
      <div className="raster2">
        <label className="feld">Name<input disabled={ro} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
        <label className="feld">Preis CHF<input disabled={ro} inputMode="decimal" value={preis} onChange={(e) => setPreis(e.target.value)} /></label>
        <label className="feld">Kategorie<input disabled={ro} list="kategorien" value={p.kategorie} onChange={(e) => setP({ ...p, kategorie: e.target.value })} /></label>
        <label className="feld">Reihenfolge<input disabled={ro} inputMode="numeric" value={String(p.sortierung)} onChange={(e) => setP({ ...p, sortierung: parseInt(e.target.value, 10) || 0 })} /></label>
      </div>
      <datalist id="kategorien">{kategorien.map((k) => <option key={k} value={k} />)}</datalist>
      <div className="feld"><span className="grau klein">Farbe</span>
        <div className="reihe">{FARBEN.map((c) => (
          <button key={c} disabled={ro} aria-label={`Farbe ${c}`} onClick={() => setP({ ...p, farbe: c })}
            style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', boxShadow: p.farbe === c ? '0 0 0 3px #fff, 0 0 0 5px #141414' : 'none' }} />
        ))}</div>
      </div>
      <h2>Mindestbestand</h2>
      <div className="raster2">
        {orte.map((l) => (
          <label key={l.id} className="feld">{orte.length > 1 ? l.name : 'Mindestbestand'}
            <input disabled={ro} inputMode="numeric" value={String(p.mindestbestand?.[l.id] ?? 0)}
              onChange={(e) => setP({ ...p, mindestbestand: { ...p.mindestbestand, [l.id]: parseInt(e.target.value, 10) || 0 } })} />
          </label>
        ))}
      </div>
      <label className="check"><input type="checkbox" disabled={ro} checked={p.aktiv} onChange={(e) => setP({ ...p, aktiv: e.target.checked })} />In der App anzeigen</label>
      <div className="grau klein">Preisänderungen gelten ab sofort. Bisherige Buchungen behalten ihren Preis.</div>
      {fehler && <div className="fehler">{fehler}</div>}
      {!ro && <button className="knopf primaer" onClick={speichern}>Speichern</button>}
    </Dialog>
  );
}
