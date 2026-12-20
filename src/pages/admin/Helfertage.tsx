import { useState } from 'react';
import { collection, doc, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, datumKurz, heuteIso, zeitKurz } from '../../lib/format';
import { Tabelle } from '../../components/Teile';
import { useDaten } from './daten';

export default function Helfertage() {
  const d = useDaten();
  const [f, setF] = useState({ datum: heuteIso(), von: '08:00', bis: '17:00', anlass: '', mitteilung: '' });
  const [fehler, setFehler] = useState('');
  const [ok, setOk] = useState('');
  const stats = (id: string) => {
    const b = d.buchungen.filter((x) => x.helfertagId === id);
    const stueck = b.reduce((a, x) => a + (x.menge ?? 0), 0);
    const wert = b.reduce((a, x) => a + (x.preis ?? 0) * (x.menge ?? 0), 0);
    return { stueck, wert };
  };
  const vorschlag = `Am ${f.datum.split('-').reverse().join('.')} ist Helfertag${f.anlass ? ` (${f.anlass})` : ''}. Die Getränke offeriert der Verein. Bitte erfasse trotzdem jedes Getränk in der App wie gewohnt, damit das Inventar stimmt. Verrechnet wird dir nichts.`;

  async function anlegen() {
    setFehler(''); setOk('');
    const von = new Date(`${f.datum}T${f.von}`), bis = new Date(`${f.datum}T${f.bis}`);
    if (!f.anlass.trim() || !(bis > von)) { setFehler('Anlass und eine gültige Zeit angeben.'); return; }
    try {
      await setDoc(doc(collection(db, `${d.pfad}/helfertage`)), { anlass: f.anlass.trim(), von: Timestamp.fromDate(von), bis: Timestamp.fromDate(bis), mitteilung: f.mitteilung.trim() || vorschlag });
      setOk('Helfertag angelegt. Die Mitteilung kannst du kopieren und an die Mitglieder senden.');
      setF({ ...f, anlass: '', mitteilung: '' });
    } catch (e) { setFehler((e as Error).message); }
  }

  return (
    <>
      <div className="seitenkopf"><div><h1>Helfertage</h1><div className="grau">Getränke auf Kosten des Vereins</div></div></div>
      <div className="spalten">
        <section className="karte stapel">
          <h2>Helfertage</h2>
          <Tabelle kopf={['Datum', 'Anlass', 'Zeit', 'Getränke', 'Kosten Verein']} rechts={[3, 4]} opt={[2]}>
            {d.helfertage.map((h) => {
              const s = stats(h.id);
              return (
                <tr key={h.id}>
                  <td className="num">{datumKurz(h.von.toDate())}</td>
                  <td><b>{h.anlass}</b></td>
                  <td className="opt num">{zeitKurz(h.von.toDate())}–{zeitKurz(h.bis.toDate())}</td>
                  <td className="rechts num">{s.stueck}</td>
                  <td className="rechts num">{chf(s.wert)}</td>
                </tr>
              );
            })}
          </Tabelle>
          {d.helfertage.length === 0 && <div className="leer">Noch keine Helfertage.</div>}
        </section>
        {d.kannAendern && (
          <section className="karte stapel">
            <h2>Helfertag anlegen</h2>
            <div className="raster2">
              <label className="feld">Datum<input type="date" value={f.datum} onChange={(e) => setF({ ...f, datum: e.target.value })} /></label>
              <label className="feld">Anlass<input value={f.anlass} onChange={(e) => setF({ ...f, anlass: e.target.value })} /></label>
              <label className="feld">Von<input type="time" value={f.von} onChange={(e) => setF({ ...f, von: e.target.value })} /></label>
              <label className="feld">Bis<input type="time" value={f.bis} onChange={(e) => setF({ ...f, bis: e.target.value })} /></label>
            </div>
            <label className="feld">Mitteilung an die Mitglieder<textarea rows={5} value={f.mitteilung || vorschlag} onChange={(e) => setF({ ...f, mitteilung: e.target.value })} /></label>
            <button className="knopf klein" onClick={() => navigator.clipboard?.writeText(f.mitteilung || vorschlag)}>Mitteilung kopieren</button>
            {fehler && <div className="fehler">{fehler}</div>}
            {ok && <div className="hinweis">{ok}</div>}
            <button className="knopf primaer" onClick={anlegen}>Helfertag anlegen</button>
          </section>
        )}
      </div>
    </>
  );
}
