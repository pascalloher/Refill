import { useState } from 'react';
import { collection, deleteDoc, doc, setDoc, writeBatch } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../../lib/firebase';
import { chf, heuteIso, isoZuCh, zuRappen } from '../../lib/format';
import { kassabuchung, lagerbewegung } from '../../lib/aktionen';
import type { Einkauf, EinkaufPosition } from '../../lib/types';
import { Dialog, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const ZAHLART = [['vereinskarte', 'Vereinskarte (Konto)'], ['bar', 'Bar aus der Kasse'], ['privat', 'Privat bezahlt, Rückerstattung aus der Kasse']] as const;

export default function Einkaeufe() {
  const d = useDaten();
  const [offen, setOffen] = useState<Einkauf | null>(null);
  const [fehler, setFehler] = useState('');

  function neu() {
    setOffen({ id: doc(collection(db, `${d.pfad}/einkaeufe`)).id, datum: heuteIso(), lieferant: '', total: 0, zahlungsart: 'vereinskarte', bezahltVon: '', positionen: [], belegPfad: null, status: 'entwurf', rueckerstattet: false });
  }
  async function rueckerstatten(e: Einkauf) {
    setFehler('');
    const b = writeBatch(db);
    await kassabuchung(d.pfad, { datum: heuteIso(), text: `Rückerstattung Einkauf ${e.lieferant} ${isoZuCh(e.datum)} an ${e.bezahltVon}`, betrag: -e.total, typ: 'ausgabe' }, b);
    b.update(doc(db, `${d.pfad}/einkaeufe/${e.id}`), { rueckerstattet: true });
    try { await b.commit(); } catch (err) { setFehler((err as Error).message); }
  }

  return (
    <>
      <div className="seitenkopf">
        <div><h1>Einkäufe</h1><div className="grau">Belege, Positionen und Lagerort</div></div>
        {d.kannAendern && <button className="knopf primaer" onClick={neu}>Einkauf erfassen</button>}
      </div>
      {fehler && <div className="fehler">{fehler}</div>}
      <section className="karte">
        <Tabelle kopf={['Datum', 'Lieferant', 'Bezahlt', 'Total', 'Status', '']} rechts={[3]} opt={[2]}>
          {d.einkaeufe.map((e) => (
            <tr key={e.id} className="klickbar" onClick={() => setOffen(e)}>
              <td className="num">{isoZuCh(e.datum)}</td>
              <td><b>{e.lieferant}</b></td>
              <td className="opt">{ZAHLART.find((z) => z[0] === e.zahlungsart)?.[1].split(',')[0]}{e.zahlungsart === 'privat' ? ` (${e.bezahltVon})` : ''}</td>
              <td className="rechts num">{chf(e.total)}</td>
              <td>{e.status === 'entwurf' ? <span className="badge gelb">Entwurf</span> : <span className="badge gruen">verbucht</span>}
                {e.zahlungsart === 'privat' && e.status === 'freigegeben' && !e.rueckerstattet && <span className="badge blau" style={{ marginLeft: 6 }}>Rückerstattung offen</span>}</td>
              <td onClick={(ev) => ev.stopPropagation()}>
                {d.kannAendern && e.zahlungsart === 'privat' && e.status === 'freigegeben' && !e.rueckerstattet &&
                  <button className="knopf klein" onClick={() => rueckerstatten(e)}>Aus Kasse auszahlen</button>}
              </td>
            </tr>
          ))}
        </Tabelle>
        {d.einkaeufe.length === 0 && <div className="leer">Noch keine Einkäufe.</div>}
      </section>
      {offen && <EinkaufDialog start={offen} schliessen={() => setOffen(null)} />}
    </>
  );
}

function EinkaufDialog({ start, schliessen }: { start: Einkauf; schliessen: () => void }) {
  const d = useDaten();
  const [e, setE] = useState<Einkauf>(start);
  const [betraege, setBetraege] = useState(start.positionen.map((p) => chf(p.betrag)));
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [belegUrl, setBelegUrl] = useState<string | null>(null);
  const gesperrt = e.status !== 'entwurf' || !d.kannAendern;
  const orte = d.lagerorte.filter((l) => l.aktiv);
  const summe = e.positionen.reduce((a, p) => a + p.betrag, 0);

  if (e.belegPfad && !belegUrl) getDownloadURL(ref(storage, e.belegPfad)).then(setBelegUrl).catch(() => {});

  const setPos = (i: number, p: Partial<EinkaufPosition>) => setE({ ...e, positionen: e.positionen.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const neuePos = () => { setE({ ...e, positionen: [...e.positionen, { produktId: d.produkte[0]?.id ?? null, text: '', menge: 1, betrag: 0, lagerortId: orte[0]?.id ?? null }] }); setBetraege([...betraege, '']); };

  async function beleg(f: File) {
    const pfad = `vereine/${d.pfad.split('/')[1]}/belege/${e.id}-${Date.now()}-${f.name.replace(/[^\w.-]/g, '_')}`;
    try { await uploadBytes(ref(storage, pfad), f); setE({ ...e, belegPfad: pfad }); setBelegUrl(null); }
    catch (err) { setFehler(`Beleg konnte nicht hochgeladen werden: ${(err as Error).message}`); }
  }
  const daten = (): Einkauf => ({ ...e, total: summe, positionen: e.positionen.map((p, i) => ({ ...p, betrag: zuRappen(betraege[i] || '0') ?? 0 })) });

  async function speichern(freigeben: boolean) {
    setFehler('');
    const x = daten();
    x.total = x.positionen.reduce((a, p) => a + p.betrag, 0);
    if (!x.lieferant.trim() || x.positionen.length === 0) { setFehler('Lieferant und mindestens eine Position angeben.'); return; }
    if (x.zahlungsart === 'privat' && !x.bezahltVon.trim()) { setFehler('Bitte angeben, wer privat bezahlt hat.'); return; }
    if (x.positionen.some((p) => p.produktId && (!Number.isInteger(p.menge) || !p.lagerortId))) { setFehler('Produktpositionen brauchen eine ganze Menge und einen Lagerort.'); return; }
    setLaeuft(true);
    const { id, ...rest } = x;
    try {
      if (!freigeben) { await setDoc(doc(db, `${d.pfad}/einkaeufe/${id}`), rest); schliessen(); return; }
      await setDoc(doc(db, `${d.pfad}/einkaeufe/${id}`), rest); // als Entwurf sichern
      const b = writeBatch(db);
      for (const p of x.positionen) {
        if (p.produktId && p.lagerortId && p.menge !== 0)
          await lagerbewegung(d.pfad, { typ: 'einkauf', produktId: p.produktId, lagerortId: p.lagerortId, menge: p.menge, grund: `${x.lieferant} ${isoZuCh(x.datum)}`, einkaufId: id }, b);
      }
      if (x.zahlungsart === 'bar') await kassabuchung(d.pfad, { datum: x.datum, text: `Einkauf ${x.lieferant}`, betrag: -x.total, typ: 'ausgabe' }, b);
      b.update(doc(db, `${d.pfad}/einkaeufe/${id}`), { status: 'freigegeben' });
      await b.commit();
      schliessen();
    } catch (err) { setFehler((err as Error).message); } finally { setLaeuft(false); }
  }
  async function verwerfen() {
    if (!confirm('Diesen Entwurf löschen?')) return;
    try { await deleteDoc(doc(db, `${d.pfad}/einkaeufe/${e.id}`)); schliessen(); } catch { schliessen(); }
  }

  return (
    <Dialog titel={start.lieferant ? `Einkauf ${start.lieferant} vom ${isoZuCh(start.datum)}` : 'Einkauf erfassen'} schliessen={schliessen}>
      {e.status === 'freigegeben' && <div className="hinweis">Dieser Einkauf ist verbucht und kann nicht mehr geändert werden. Korrekturen im Inventar buchen.</div>}
      <div className="raster2">
        <label className="feld">Datum<input type="date" disabled={gesperrt} value={e.datum} onChange={(x) => setE({ ...e, datum: x.target.value })} /></label>
        <label className="feld">Lieferant<input disabled={gesperrt} value={e.lieferant} onChange={(x) => setE({ ...e, lieferant: x.target.value })} /></label>
      </div>
      <label className="feld">Bezahlt mit
        <select disabled={gesperrt} value={e.zahlungsart} onChange={(x) => setE({ ...e, zahlungsart: x.target.value as Einkauf['zahlungsart'] })}>
          {ZAHLART.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </label>
      {e.zahlungsart === 'privat' && <label className="feld">Bezahlt von<input disabled={gesperrt} value={e.bezahltVon} onChange={(x) => setE({ ...e, bezahltVon: x.target.value })} /></label>}
      <div className="reihe">
        {belegUrl && <a href={belegUrl} target="_blank" rel="noreferrer">Beleg ansehen</a>}
        {!gesperrt && <label className="knopf klein">Belegfoto hochladen<input type="file" accept="image/*,application/pdf" hidden onChange={(x) => x.target.files?.[0] && beleg(x.target.files[0])} /></label>}
      </div>
      <h2>Positionen</h2>
      {e.positionen.map((p, i) => (
        <div key={i} className="karte stapel" style={{ background: 'var(--grund)', boxShadow: 'none', padding: 12, gap: 8 }}>
          <div className="raster2">
            <label className="feld">Produkt
              <select disabled={gesperrt} value={p.produktId ?? ''} onChange={(x) => setPos(i, { produktId: x.target.value || null })}>
                {d.produkte.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                <option value="">Pfand / Sonstiges (ohne Lager)</option>
              </select>
            </label>
            {p.produktId ? (
              orte.length > 1 ? (
                <label className="feld">Lagerort
                  <select disabled={gesperrt} value={p.lagerortId ?? ''} onChange={(x) => setPos(i, { lagerortId: x.target.value })}>
                    {orte.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>
              ) : <div />
            ) : <label className="feld">Bezeichnung<input disabled={gesperrt} value={p.text} onChange={(x) => setPos(i, { text: x.target.value })} /></label>}
            <label className="feld">Menge (Stück, Rückgabe negativ)<input disabled={gesperrt} inputMode="numeric" value={String(p.menge)} onChange={(x) => setPos(i, { menge: parseInt(x.target.value, 10) || 0 })} /></label>
            <label className="feld">Betrag CHF<input disabled={gesperrt} inputMode="decimal" value={betraege[i] ?? ''}
              onChange={(x) => { const n = [...betraege]; n[i] = x.target.value; setBetraege(n); setPos(i, { betrag: zuRappen(x.target.value) ?? 0 }); }} /></label>
          </div>
          {!gesperrt && <button className="knopf klein" onClick={() => { setE({ ...e, positionen: e.positionen.filter((_, j) => j !== i) }); setBetraege(betraege.filter((_, j) => j !== i)); }}>Position entfernen</button>}
        </div>
      ))}
      {!gesperrt && <button className="knopf klein" onClick={neuePos}>Position hinzufügen</button>}
      <div className="reihe" style={{ justifyContent: 'space-between', fontSize: 18 }}><span>Total</span><b className="num">CHF {chf(summe)}</b></div>
      {fehler && <div className="fehler">{fehler}</div>}
      {!gesperrt && (
        <div className="reihe" style={{ justifyContent: 'flex-end' }}>
          {start.lieferant && <button className="knopf" onClick={verwerfen}>Entwurf löschen</button>}
          <button className="knopf" disabled={laeuft} onClick={() => speichern(false)}>Als Entwurf speichern</button>
          <button className="knopf primaer" disabled={laeuft} onClick={() => speichern(true)}>Freigeben und einlagern</button>
        </div>
      )}
    </Dialog>
  );
}

