import { useMemo, useState } from 'react';
import { writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { datumKurz } from '../../lib/format';
import { bestand, menge } from '../../lib/rechnen';
import { lagerbewegung } from '../../lib/aktionen';
import { Dialog, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const GRUENDE = ['Bruch', 'Schwund', 'abgelaufen', 'Zählfehler', 'nicht erfasster Konsum', 'Anfangsbestand', 'Sonstiges'];

export default function Inventar() {
  const d = useDaten();
  const orte = d.lagerorte.filter((l) => l.aktiv);
  const mehrere = orte.length > 1;
  const best = useMemo(() => bestand(d.lager, d.buchungen), [d.lager, d.buchungen]);
  const produkte = d.produkte.filter((p) => p.aktiv);
  const [dialog, setDialog] = useState<'korrektur' | 'umlagerung' | 'inventur' | null>(null);
  const total = (pid: string) => orte.reduce((a, l) => a + menge(best, pid, l.id), 0);
  const differenzen = d.lager.filter((b) => b.typ === 'inventur' || b.typ === 'korrektur')
    .sort((a, b) => (b.zeit?.toMillis() ?? 0) - (a.zeit?.toMillis() ?? 0)).slice(0, 30);

  const zelle = (pid: string, lid: string) => {
    const n = menge(best, pid, lid);
    const min = d.produkte.find((p) => p.id === pid)?.mindestbestand?.[lid] ?? 0;
    return <><b>{n}</b>{min > 0 && <span className="grau klein"> / {min}</span>}{min > 0 && n < min && <> <span className="badge rot">Nachschub</span></>}</>;
  };

  return (
    <>
      <div className="seitenkopf">
        <div><h1>Inventar</h1><div className="grau">{mehrere ? orte.map((o) => o.name).join(', ') : 'Bestand'}</div></div>
        {d.kannAendern && (
          <div className="reihe">
            <button className="knopf" onClick={() => setDialog('korrektur')}>Korrektur buchen</button>
            {mehrere && <button className="knopf" onClick={() => setDialog('umlagerung')}>Umlagerung</button>}
            <button className="knopf primaer" onClick={() => setDialog('inventur')}>Inventur</button>
          </div>
        )}
      </div>
      <section className="karte stapel">
        <div className="grau klein">Ist-Bestand / Mindestbestand. Der Bestand ergibt sich aus Einkäufen, Konsum und Korrekturen.</div>
        <Tabelle kopf={['Produkt', ...(mehrere ? orte.map((o) => o.name) : ['Bestand']), ...(mehrere ? ['Total'] : [])]}
          rechts={mehrere ? [...orte.map((_, i) => i + 1), orte.length + 1] : [1]}>
          {produkte.map((p) => (
            <tr key={p.id}>
              <td><b>{p.name}</b></td>
              {(mehrere ? orte : orte.slice(0, 1)).map((l) => <td key={l.id} className="rechts num">{zelle(p.id, l.id)}</td>)}
              {mehrere && <td className="rechts num">{total(p.id)}</td>}
            </tr>
          ))}
        </Tabelle>
      </section>
      <section className="karte stapel">
        <h2>Korrekturen und Inventurdifferenzen</h2>
        <Tabelle kopf={['Datum', ...(mehrere ? ['Lagerort'] : []), 'Produkt', 'Menge', 'Grund']} rechts={[mehrere ? 3 : 2]}>
          {differenzen.map((b) => (
            <tr key={b.id}>
              <td className="num">{b.zeit ? datumKurz(b.zeit.toDate()) : ''}</td>
              {mehrere && <td>{d.lagerorte.find((l) => l.id === b.lagerortId)?.name}</td>}
              <td>{d.produkte.find((p) => p.id === b.produktId)?.name}</td>
              <td className="rechts num">{b.menge > 0 ? `+${b.menge}` : b.menge}</td>
              <td>{b.grund}</td>
            </tr>
          ))}
        </Tabelle>
        {differenzen.length === 0 && <div className="leer">Noch keine Korrekturen.</div>}
      </section>
      {dialog === 'korrektur' && <Korrektur schliessen={() => setDialog(null)} />}
      {dialog === 'umlagerung' && <Umlagerung schliessen={() => setDialog(null)} best={best} />}
      {dialog === 'inventur' && <Inventur schliessen={() => setDialog(null)} best={best} />}
    </>
  );
}

function OrtWahl({ wert, setWert, label = 'Lagerort' }: { wert: string; setWert: (s: string) => void; label?: string }) {
  const d = useDaten();
  const orte = d.lagerorte.filter((l) => l.aktiv);
  if (orte.length < 2) return null;
  return <label className="feld">{label}<select value={wert} onChange={(e) => setWert(e.target.value)}>{orte.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>;
}

function Korrektur({ schliessen }: { schliessen: () => void }) {
  const d = useDaten();
  const [f, setF] = useState({ produktId: d.produkte[0]?.id ?? '', lagerortId: d.lagerorte.find((l) => l.aktiv)?.id ?? '', menge: '', grund: GRUENDE[0] });
  const [fehler, setFehler] = useState('');
  async function buchen() {
    const n = parseInt(f.menge, 10);
    if (!n) { setFehler('Menge angeben, z. B. -3 oder 24.'); return; }
    try {
      await lagerbewegung(d.pfad, { typ: f.grund === 'Anfangsbestand' ? 'anfang' : 'korrektur', produktId: f.produktId, lagerortId: f.lagerortId, menge: n, grund: f.grund });
      schliessen();
    } catch (e) { setFehler((e as Error).message); }
  }
  return (
    <Dialog titel="Korrektur buchen" schliessen={schliessen}>
      <label className="feld">Produkt<select value={f.produktId} onChange={(e) => setF({ ...f, produktId: e.target.value })}>{d.produkte.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <OrtWahl wert={f.lagerortId} setWert={(v) => setF({ ...f, lagerortId: v })} />
      <div className="raster2">
        <label className="feld">Menge (+/−)<input inputMode="numeric" value={f.menge} onChange={(e) => setF({ ...f, menge: e.target.value })} /></label>
        <label className="feld">Grund<select value={f.grund} onChange={(e) => setF({ ...f, grund: e.target.value })}>{GRUENDE.map((g) => <option key={g}>{g}</option>)}</select></label>
      </div>
      {fehler && <div className="fehler">{fehler}</div>}
      <button className="knopf primaer" onClick={buchen}>Buchen</button>
    </Dialog>
  );
}

function Umlagerung({ schliessen, best }: { schliessen: () => void; best: Map<string, Map<string, number>> }) {
  const d = useDaten();
  const orte = d.lagerorte.filter((l) => l.aktiv);
  const [f, setF] = useState({ produktId: d.produkte[0]?.id ?? '', von: orte[0]?.id ?? '', nach: orte[1]?.id ?? '', menge: '' });
  const [fehler, setFehler] = useState('');
  async function buchen() {
    const n = parseInt(f.menge, 10);
    if (!n || n < 0 || f.von === f.nach) { setFehler('Positive Menge und zwei verschiedene Orte angeben.'); return; }
    const b = writeBatch(db);
    const von = orte.find((o) => o.id === f.von)!.name, nach = orte.find((o) => o.id === f.nach)!.name;
    await lagerbewegung(d.pfad, { typ: 'umlagerung', produktId: f.produktId, lagerortId: f.von, menge: -n, grund: `nach ${nach}` }, b);
    await lagerbewegung(d.pfad, { typ: 'umlagerung', produktId: f.produktId, lagerortId: f.nach, menge: n, grund: `von ${von}` }, b);
    try { await b.commit(); schliessen(); } catch (e) { setFehler((e as Error).message); }
  }
  return (
    <Dialog titel="Umlagerung" schliessen={schliessen}>
      <label className="feld">Produkt<select value={f.produktId} onChange={(e) => setF({ ...f, produktId: e.target.value })}>{d.produkte.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="raster2">
        <OrtWahl label="Von" wert={f.von} setWert={(v) => setF({ ...f, von: v })} />
        <OrtWahl label="Nach" wert={f.nach} setWert={(v) => setF({ ...f, nach: v })} />
      </div>
      <div className="grau klein">Im Ausgangsort vorhanden: {menge(best, f.produktId, f.von)}</div>
      <label className="feld">Menge<input inputMode="numeric" value={f.menge} onChange={(e) => setF({ ...f, menge: e.target.value })} /></label>
      {fehler && <div className="fehler">{fehler}</div>}
      <button className="knopf primaer" onClick={buchen}>Umlagern</button>
    </Dialog>
  );
}

function Inventur({ schliessen, best }: { schliessen: () => void; best: Map<string, Map<string, number>> }) {
  const d = useDaten();
  const [ort, setOrt] = useState(d.lagerorte.find((l) => l.aktiv)?.id ?? '');
  const [gezaehlt, setGezaehlt] = useState<Record<string, string>>({});
  const [fehler, setFehler] = useState('');
  const produkte = d.produkte.filter((p) => p.aktiv);
  async function speichern() {
    const b = writeBatch(db);
    let n = 0;
    for (const p of produkte) {
      const t = gezaehlt[p.id];
      if (t === undefined || t === '') continue;
      const diff = (parseInt(t, 10) || 0) - menge(best, p.id, ort);
      if (diff !== 0) { await lagerbewegung(d.pfad, { typ: 'inventur', produktId: p.id, lagerortId: ort, menge: diff, grund: 'Inventurdifferenz' }, b); n++; }
    }
    try { if (n) await b.commit(); schliessen(); } catch (e) { setFehler((e as Error).message); }
  }
  return (
    <Dialog titel="Inventur" schliessen={schliessen}>
      <OrtWahl wert={ort} setWert={setOrt} />
      <div className="grau klein">Gezählte Menge eintragen. Leere Felder werden nicht verändert. Die Differenz zum Soll wird als Inventurdifferenz gebucht.</div>
      <Tabelle kopf={['Produkt', 'Soll', 'Gezählt']} rechts={[1]}>
        {produkte.map((p) => (
          <tr key={p.id}>
            <td>{p.name}</td>
            <td className="rechts num">{menge(best, p.id, ort)}</td>
            <td><input className="eingabe" style={{ width: 90 }} inputMode="numeric" aria-label={`Gezählt ${p.name}`} value={gezaehlt[p.id] ?? ''} onChange={(e) => setGezaehlt({ ...gezaehlt, [p.id]: e.target.value })} /></td>
          </tr>
        ))}
      </Tabelle>
      {fehler && <div className="fehler">{fehler}</div>}
      <button className="knopf primaer" onClick={speichern}>Inventur speichern</button>
    </Dialog>
  );
}
