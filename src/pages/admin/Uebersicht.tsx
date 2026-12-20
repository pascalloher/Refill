import { Link } from 'react-router-dom';
import { useVerein } from '../../lib/sitzung';
import { chf, datumKurz, zeitKurz } from '../../lib/format';
import { bestand, menge, saldiJeMitglied, zeitMs } from '../../lib/rechnen';
import { Kpi, Tabelle } from '../../components/Teile';
import { mitgliedName, useDaten } from './daten';

export default function Uebersicht() {
  const { verein } = useVerein();
  const d = useDaten();
  const saldi = saldiJeMitglied(d.buchungen);
  const offen = [...saldi.values()].filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const guthaben = [...saldi.values()].filter((x) => x < 0).reduce((a, b) => a - b, 0);
  const kasse = d.kassa.reduce((a, k) => a + k.betrag, 0);
  const jahr = new Date().getFullYear();
  const konsumJahr = d.buchungen.filter((b) => (b.typ === 'konsum' || b.typ === 'storno') && new Date(zeitMs(b)).getFullYear() === jahr)
    .reduce((a, b) => a + b.betrag, 0);
  const best = bestand(d.lager, d.buchungen);

  const todo: { text: string; link: string; art: string }[] = [];
  for (const p of d.produkte.filter((x) => x.aktiv)) {
    for (const l of d.lagerorte.filter((x) => x.aktiv)) {
      const min = p.mindestbestand?.[l.id] ?? 0;
      const ist = menge(best, p.id, l.id);
      if (min > 0 && ist < min) todo.push({ art: 'Nachschub', text: `${p.name} in ${l.name}: ${ist} von mindestens ${min}`, link: 'inventar' });
    }
  }
  for (const e of d.einkaeufe.filter((x) => x.status === 'entwurf')) todo.push({ art: 'Prüfen', text: `Einkauf ${e.lieferant} vom ${e.datum} ist ein Entwurf`, link: 'einkaeufe' });
  for (const e of d.einkaeufe.filter((x) => x.status === 'freigegeben' && x.zahlungsart === 'privat' && !x.rueckerstattet))
    todo.push({ art: 'Auszahlen', text: `Rückerstattung CHF ${chf(e.total)} an ${e.bezahltVon || 'Einkäufer'} (${e.lieferant}, ${e.datum})`, link: 'einkaeufe' });
  if (verein.schuldengrenze) {
    const ueber = [...saldi.entries()].filter(([, s]) => s > verein.schuldengrenze!);
    if (ueber.length) todo.push({ art: 'Grenze', text: `${ueber.length} Mitglied(er) über CHF ${chf(verein.schuldengrenze)}`, link: 'mitglieder' });
  }

  const letzte = [...d.buchungen].sort((a, b) => zeitMs(b) - zeitMs(a)).slice(0, 8);

  return (
    <>
      <div className="seitenkopf"><div><h1>Übersicht</h1><div className="grau">{verein.name}</div></div></div>
      <div className="kpis">
        <Kpi dunkel titel="Offene Salden" wert={`CHF ${chf(offen)}`} text={`Guthaben CHF ${chf(guthaben)}`} />
        <Kpi titel="Kassenbestand Soll" wert={`CHF ${chf(kasse)}`} text="laut Kassabuch" />
        <Kpi titel={`Konsum ${jahr}`} wert={`CHF ${chf(konsumJahr)}`} text="ohne Helfertage" />
        <Kpi titel="Mitglieder" wert={String(d.mitglieder.filter((m) => m.aktiv).length)} text="aktiv" />
      </div>
      <div className="spalten">
        <section className="karte stapel">
          <h2>Zu erledigen</h2>
          {todo.length === 0 && <div className="grau">Nichts offen.</div>}
          {todo.map((t, i) => (
            <div key={i} className="reihe" style={{ borderBottom: '1px solid #F0ECE7', paddingBottom: 10 }}>
              <span className="badge gelb">{t.art}</span>
              <span style={{ flex: '1 1 200px' }}>{t.text}</span>
              <Link className="knopf klein" to={`../${t.link}`}>Öffnen</Link>
            </div>
          ))}
        </section>
        <section className="karte stapel">
          <h2>Letzte Buchungen</h2>
          <Tabelle kopf={['Zeit', 'Buchung', 'CHF']} rechts={[2]}>
            {letzte.map((b) => {
              const z = new Date(zeitMs(b));
              return (
                <tr key={b.id}>
                  <td className="num">{datumKurz(z)} {zeitKurz(z)}</td>
                  <td>{mitgliedName(d.mitglieder, b.mitgliedId)} · {b.typ === 'konsum' ? `${b.menge}× ${b.produktName}` : b.typ === 'storno' ? `Storno ${b.produktName}` : b.text || b.typ}</td>
                  <td className="rechts num">{chf(b.betrag)}</td>
                </tr>
              );
            })}
          </Tabelle>
        </section>
      </div>
    </>
  );
}
