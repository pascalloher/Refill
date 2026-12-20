import { useState } from 'react';
import { chf, heuteIso, isoZuCh, zuRappen } from '../../lib/format';
import { kassabuchung } from '../../lib/aktionen';
import type { KassaTyp } from '../../lib/types';
import { Kpi, Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

const TYPEN: [KassaTyp, string, number][] = [
  ['einnahme', 'Einnahme', 1], ['ausgabe', 'Ausgabe', -1], ['bezug', 'Bargeld vom Konto bezogen', 1],
  ['einzahlung', 'Einzahlung aufs Konto', -1], ['anfang', 'Anfangsbestand', 1]
];
const MUENZEN = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5];

export default function Kassabuch() {
  const d = useDaten();
  const soll = d.kassa.reduce((a, k) => a + k.betrag, 0);
  const [f, setF] = useState({ typ: 'ausgabe' as KassaTyp, betrag: '', text: '', datum: heuteIso() });
  const [zaehl, setZaehl] = useState<Record<number, string>>({});
  const [fehler, setFehler] = useState('');
  const gezaehlt = MUENZEN.reduce((a, w) => a + w * (parseInt(zaehl[w] || '0', 10) || 0), 0);

  // laufender Saldo (älteste zuerst rechnen, neueste zuerst zeigen)
  const chrono = [...d.kassa].reverse();
  let s = 0;
  const mitSaldo = chrono.map((k) => ({ ...k, nachher: (s += k.betrag) })).reverse();
  const letzterSturz = d.kassa.find((k) => k.typ === 'differenz');

  async function buchen() {
    setFehler('');
    const r = zuRappen(f.betrag);
    if (r === null || r <= 0 || !f.text.trim()) { setFehler('Positiven Betrag und Text angeben.'); return; }
    const vorz = TYPEN.find((t) => t[0] === f.typ)![2];
    try { await kassabuchung(d.pfad, { datum: f.datum, text: f.text.trim(), betrag: vorz * r, typ: f.typ }); setF({ ...f, betrag: '', text: '' }); }
    catch (e) { setFehler((e as Error).message); }
  }
  async function sturz() {
    const diff = gezaehlt - soll;
    try {
      await kassabuchung(d.pfad, { datum: heuteIso(), text: `Kassensturz: gezählt CHF ${chf(gezaehlt)}, Differenz CHF ${chf(diff)}`, betrag: diff, typ: 'differenz' });
      setZaehl({});
    } catch (e) { setFehler((e as Error).message); }
  }

  return (
    <>
      <div className="seitenkopf"><div><h1>Kassabuch</h1><div className="grau">Bargeld in der Getränkekasse</div></div></div>
      <div className="kpis">
        <Kpi dunkel titel="Kassenbestand Soll" wert={`CHF ${chf(soll)}`} />
        <Kpi titel="Letzter Kassensturz" wert={letzterSturz ? isoZuCh(letzterSturz.datum) : '–'} text={letzterSturz ? `Differenz CHF ${chf(letzterSturz.betrag)}` : ''} />
        <Kpi titel="Einträge" wert={String(d.kassa.length)} />
        <Kpi titel="Gezählt" wert={`CHF ${chf(gezaehlt)}`} text="im Kassensturz unten" />
      </div>
      <div className="spalten">
        <section className="karte stapel">
          <h2>Buchungen</h2>
          <Tabelle kopf={['Datum', 'Text', 'Betrag', 'Saldo']} rechts={[2, 3]}>
            {mitSaldo.map((k) => (
              <tr key={k.id}><td className="num">{isoZuCh(k.datum)}</td><td>{k.text}</td><td className="rechts num">{chf(k.betrag)}</td><td className="rechts num">{chf(k.nachher)}</td></tr>
            ))}
          </Tabelle>
          {d.kassa.length === 0 && <div className="leer">Noch keine Einträge. Beginne mit dem Anfangsbestand.</div>}
        </section>
        {d.kannAendern && (
          <div className="stapel">
            <section className="karte stapel">
              <h2>Eintrag erfassen</h2>
              <label className="feld">Art<select value={f.typ} onChange={(e) => setF({ ...f, typ: e.target.value as KassaTyp })}>{TYPEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <div className="raster2">
                <label className="feld">Betrag CHF<input inputMode="decimal" value={f.betrag} onChange={(e) => setF({ ...f, betrag: e.target.value })} /></label>
                <label className="feld">Datum<input type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></label>
              </div>
              <label className="feld">Text<input value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></label>
              {fehler && <div className="fehler">{fehler}</div>}
              <button className="knopf primaer" onClick={buchen}>Eintragen</button>
            </section>
            <section className="karte stapel">
              <h2>Kassensturz</h2>
              <div className="raster2" style={{ columnGap: 20 }}>
                {MUENZEN.map((w) => (
                  <label key={w} className="reihe" style={{ justifyContent: 'space-between' }}>
                    <span>CHF {chf(w)}</span>
                    <input className="eingabe" style={{ width: 80, textAlign: 'right' }} inputMode="numeric" aria-label={`Anzahl CHF ${chf(w)}`}
                      value={zaehl[w] ?? ''} onChange={(e) => setZaehl({ ...zaehl, [w]: e.target.value })} />
                  </label>
                ))}
              </div>
              <div className="reihe" style={{ justifyContent: 'space-between' }}><span>Gezählt</span><b className="num">CHF {chf(gezaehlt)}</b></div>
              <div className="reihe" style={{ justifyContent: 'space-between' }}><span>Differenz zu Soll</span><b className="num">CHF {chf(gezaehlt - soll)}</b></div>
              <button className="knopf" onClick={sturz}>Kassensturz speichern</button>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
