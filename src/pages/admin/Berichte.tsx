import { useState } from 'react';
import writeXlsxFile from 'write-excel-file/browser';
import { useVerein } from '../../lib/sitzung';
import { chf, datumKurz, heuteIso } from '../../lib/format';
import { bestand, menge, saldiJeMitglied, zeitMs } from '../../lib/rechnen';
import { Kpi, Tabelle } from '../../components/Teile';
import { mitgliedName, useDaten } from './daten';

type Zelle = string | number | null;
const fett = (t: string) => ({ value: t, fontWeight: 'bold' as const });
const fr = (rappen: number) => Math.round(rappen) / 100;

export default function Berichte() {
  const { verein } = useVerein();
  const d = useDaten();
  const jahre = Array.from(new Set(d.buchungen.map((b) => new Date(zeitMs(b)).getFullYear()))).sort((a, b) => b - a);
  const [jahr, setJahr] = useState(jahre[0] ?? new Date().getFullYear());
  const [fehler, setFehler] = useState('');
  const imJahr = (ms: number) => new Date(ms).getFullYear() === jahr;

  const konsum = d.buchungen.filter((b) => (b.typ === 'konsum' || b.typ === 'storno') && imJahr(zeitMs(b))).reduce((a, b) => a + b.betrag, 0);
  const helfer = d.buchungen.filter((b) => b.helfertagId && imJahr(zeitMs(b))).reduce((a, b) => a + (b.preis ?? 0) * (b.menge ?? 0), 0);
  const zahlungen = d.buchungen.filter((b) => b.typ === 'zahlung' && (b.datum ?? '').startsWith(String(jahr))).reduce((a, b) => a - b.betrag, 0);
  const einkaeufe = d.einkaeufe.filter((e) => e.status === 'freigegeben' && e.datum.startsWith(String(jahr))).reduce((a, e) => a + e.total, 0);
  const saldi = saldiJeMitglied(d.buchungen);
  const offen = [...saldi.values()].reduce((a, b) => a + b, 0);

  async function exportieren(art: 'salden' | 'buchungen' | 'inventar' | 'alles') {
    setFehler('');
    const salden: Zelle[][] = d.mitglieder.map((m) => [m.name, m.vorname, m.email, m.referenz, fr(saldi.get(m.id) ?? 0)]);
    const buchungen: Zelle[][] = [...d.buchungen].sort((a, b) => zeitMs(a) - zeitMs(b)).map((b) => [
      datumKurz(new Date(zeitMs(b))), mitgliedName(d.mitglieder, b.mitgliedId), b.typ, b.produktName ?? b.text ?? '', b.menge ?? null, fr(b.betrag),
      d.bezugsorte.find((o) => o.id === b.bezugsortId)?.name ?? '', b.helfertagId ? 'ja' : ''
    ]);
    const best = bestand(d.lager, d.buchungen);
    const inventar: Zelle[][] = d.produkte.map((p) => [p.name, ...d.lagerorte.map((l) => menge(best, p.id, l.id))]);
    const blatt = (name: string, kopf: string[], rows: Zelle[][]) => ({ sheet: name, data: [kopf.map(fett), ...rows.map((r) => r.map((v) => ({ value: v })))] });
    const blaetter = {
      salden: blatt('Salden', ['Name', 'Vorname', 'E-Mail', 'Referenz', 'Saldo CHF'], salden),
      buchungen: blatt('Buchungen', ['Datum', 'Mitglied', 'Typ', 'Text', 'Menge', 'Betrag CHF', 'Bezugsort', 'Helfertag'], buchungen),
      inventar: blatt('Inventar', ['Produkt', ...d.lagerorte.map((l) => l.name)], inventar)
    };
    const auswahl = art === 'alles' ? Object.values(blaetter) : [blaetter[art]];
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await writeXlsxFile(auswahl as any).toFile(`${verein.kurz}-${art}-${heuteIso()}.xlsx`);
    } catch (e) { setFehler((e as Error).message); }
  }

  return (
    <>
      <div className="seitenkopf">
        <div><h1>Berichte & Export</h1><div className="grau">Jahresrechnung der Getränkekasse</div></div>
        <select className="eingabe" style={{ width: 'auto' }} aria-label="Jahr" value={jahr} onChange={(e) => setJahr(Number(e.target.value))}>
          {(jahre.length ? jahre : [jahr]).map((j) => <option key={j} value={j}>{j}</option>)}
        </select>
      </div>
      <div className="kpis">
        <Kpi dunkel titel={`Konsum ${jahr}`} wert={`CHF ${chf(konsum)}`} text="verrechnet an Mitglieder" />
        <Kpi titel="Zahlungen" wert={`CHF ${chf(zahlungen)}`} text="Getränkeanteil" />
        <Kpi titel="Einkäufe" wert={`CHF ${chf(einkaeufe)}`} text="freigegeben" />
        <Kpi titel="Helfertage" wert={`CHF ${chf(helfer)}`} text="offeriert vom Verein" />
      </div>
      <div className="spalten">
        <section className="karte stapel">
          <h2>Jahresrechnung {jahr}</h2>
          <Tabelle kopf={['Position', 'CHF']} rechts={[1]}>
            <tr><td>Konsum verrechnet</td><td className="rechts num">{chf(konsum)}</td></tr>
            <tr><td>Einkäufe</td><td className="rechts num">{chf(-einkaeufe)}</td></tr>
            <tr><td><b>Ergebnis Getränkekasse</b></td><td className="rechts num"><b>{chf(konsum - einkaeufe)}</b></td></tr>
            <tr><td>Getränke offeriert an Helfertagen (Kosten Verein)</td><td className="rechts num">{chf(helfer)}</td></tr>
            <tr><td>Ausstehende Salden heute (alle Jahre)</td><td className="rechts num">{chf(offen)}</td></tr>
          </Tabelle>
        </section>
        <section className="karte stapel">
          <h2>Export nach Excel</h2>
          <button className="knopf" onClick={() => exportieren('salden')}>Salden aller Mitglieder</button>
          <button className="knopf" onClick={() => exportieren('buchungen')}>Alle Buchungen</button>
          <button className="knopf" onClick={() => exportieren('inventar')}>Inventar je Lagerort</button>
          <button className="knopf primaer" onClick={() => exportieren('alles')}>Alles in einer Datei</button>
          {fehler && <div className="fehler">{fehler}</div>}
        </section>
      </div>
    </>
  );
}
