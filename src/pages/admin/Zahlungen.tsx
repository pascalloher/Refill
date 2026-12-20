import { useState } from 'react';
import { writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, heuteIso, isoZuCh, zuRappen } from '../../lib/format';
import { saldiJeMitglied } from '../../lib/rechnen';
import { kassabuchung, kassierBuchung } from '../../lib/aktionen';
import { Tabelle } from '../../components/Teile';
import { mitgliedName, useDaten } from './daten';

const ARTEN = [['twint', 'TWINT'], ['bar', 'Bar'], ['bank', 'Bank / Vereinskonto']] as const;

export default function Zahlungen() {
  const d = useDaten();
  const saldi = saldiJeMitglied(d.buchungen);
  const [f, setF] = useState({ mitgliedId: '', betrag: '', beitrag: '', art: 'twint' as 'twint' | 'bar' | 'bank', datum: heuteIso(), text: '' });
  const [fehler, setFehler] = useState('');
  const [ok, setOk] = useState('');
  const zahlungen = d.buchungen.filter((b) => b.typ === 'zahlung').sort((a, b) => (b.datum ?? '').localeCompare(a.datum ?? ''));
  const offen = f.mitgliedId ? saldi.get(f.mitgliedId) ?? 0 : 0;

  async function speichern() {
    setFehler(''); setOk('');
    const total = zuRappen(f.betrag);
    const beitrag = f.beitrag ? zuRappen(f.beitrag) : 0;
    if (!f.mitgliedId || total === null || total <= 0 || beitrag === null || beitrag < 0 || beitrag >= total) {
      setFehler('Mitglied und einen positiven Betrag angeben. Der Beitragsanteil muss kleiner als der Betrag sein.'); return;
    }
    const getraenke = total - beitrag;
    const name = mitgliedName(d.mitglieder, f.mitgliedId);
    const b = writeBatch(db);
    await kassierBuchung(d.pfad, {
      typ: 'zahlung', mitgliedId: f.mitgliedId, betrag: -getraenke, art: f.art, datum: f.datum,
      text: f.text.trim() || `Zahlung ${ARTEN.find((a) => a[0] === f.art)![1]}`, beitrag: beitrag || undefined
    }, b);
    // Bargeld landet in der Kasse
    if (f.art === 'bar') await kassabuchung(d.pfad, { datum: f.datum, text: `Bareinnahme ${name}`, betrag: getraenke, typ: 'einnahme' }, b);
    try { await b.commit(); setOk(`CHF ${chf(getraenke)} für ${name} verbucht${beitrag ? `, CHF ${chf(beitrag)} als Beitrag ausgewiesen` : ''}.`); setF({ ...f, betrag: '', beitrag: '', text: '' }); }
    catch (e) { setFehler((e as Error).message); }
  }

  return (
    <>
      <div className="seitenkopf"><div><h1>Zahlungen</h1><div className="grau">TWINT, Bar und Bank</div></div></div>
      <div className="spalten">
        {d.kannAendern && (
          <section className="karte stapel">
            <h2>Zahlung erfassen</h2>
            <label className="feld">Mitglied
              <select value={f.mitgliedId} onChange={(e) => setF({ ...f, mitgliedId: e.target.value })}>
                <option value="">Bitte wählen</option>
                {d.mitglieder.map((m) => <option key={m.id} value={m.id}>{m.name} {m.vorname} ({chf(saldi.get(m.id) ?? 0)})</option>)}
              </select>
            </label>
            {f.mitgliedId && <div className="grau klein">Offener Betrag: CHF {chf(offen)}</div>}
            <div className="raster2">
              <label className="feld">Betrag CHF<input inputMode="decimal" value={f.betrag} onChange={(e) => setF({ ...f, betrag: e.target.value })} /></label>
              <label className="feld">davon Mitgliederbeitrag<input inputMode="decimal" placeholder="0.00" value={f.beitrag} onChange={(e) => setF({ ...f, beitrag: e.target.value })} /></label>
              <label className="feld">Art<select value={f.art} onChange={(e) => setF({ ...f, art: e.target.value as typeof f.art })}>{ARTEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <label className="feld">Datum<input type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></label>
            </div>
            <label className="feld">Bemerkung<input value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
            {fehler && <div className="fehler">{fehler}</div>}
            {ok && <div className="hinweis">{ok}</div>}
            <button className="knopf primaer" onClick={speichern}>Zahlung verbuchen</button>
            <div className="grau klein">Bar-Zahlungen werden zusätzlich als Einnahme ins Kassabuch eingetragen.</div>
          </section>
        )}
        <section className="karte stapel">
          <h2>Erfasste Zahlungen</h2>
          <Tabelle kopf={['Datum', 'Mitglied', 'Art', 'Getränke', 'Beitrag']} rechts={[3, 4]} opt={[2, 4]}>
            {zahlungen.map((z) => (
              <tr key={z.id}>
                <td className="num">{z.datum ? isoZuCh(z.datum) : ''}</td>
                <td>{mitgliedName(d.mitglieder, z.mitgliedId)}</td>
                <td className="opt">{ARTEN.find((a) => a[0] === z.art)?.[1]}</td>
                <td className="rechts num">{chf(-z.betrag)}</td>
                <td className="rechts num opt">{z.beitrag ? chf(z.beitrag) : ''}</td>
              </tr>
            ))}
          </Tabelle>
          {zahlungen.length === 0 && <div className="leer">Noch keine Zahlungen.</div>}
        </section>
      </div>
    </>
  );
}
