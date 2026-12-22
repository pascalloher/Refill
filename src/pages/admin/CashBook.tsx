import { useState } from 'react';
import { chf, isoToCh, todayIso, toRappen } from '../../lib/format';
import { recordCash } from '../../lib/actions';
import { useSubmit } from '../../lib/submit';
import type { CashEntryType } from '../../lib/types';
import { Kpi, Table } from '../../components/ui';
import { useAdminData } from './data';
import { cleanText } from '../../lib/text';

const TYPES: [CashEntryType, string, number][] = [
  ['income', 'Einnahme', 1], ['expense', 'Ausgabe', -1], ['withdrawal', 'Bargeld vom Konto bezogen', 1],
  ['deposit', 'Einzahlung aufs Konto', -1], ['opening', 'Anfangsbestand', 1]
];
const DENOMINATIONS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5];

export default function CashBook() {
  const d = useAdminData();
  const target = d.cashBook.reduce((a, c) => a + c.amount, 0);
  const [f, setF] = useState({ type: 'expense' as CashEntryType, amount: '', note: '', date: todayIso() });
  const [counts, setCounts] = useState<Record<number, string>>({});
  const { busy, error, setError, submit } = useSubmit();
  const counted = DENOMINATIONS.reduce((a, v) => a + v * (parseInt(counts[v] || '0', 10) || 0), 0);

  let running = 0;
  const rows = [...d.cashBook].reverse().map((c) => ({ ...c, after: (running += c.amount) })).reverse();
  const lastCount = d.cashBook.find((c) => c.type === 'difference');

  async function add() {
    setError('');
    const r = toRappen(f.amount);
    if (r === null || r <= 0 || !cleanText(f.note)) { setError('Positiven Betrag und Text angeben.'); return; }
    const sign = TYPES.find((t) => t[0] === f.type)![2];
    if (await submit(() => recordCash(d.ctx, { date: f.date, note: cleanText(f.note), amount: sign * r, type: f.type }))) setF({ ...f, amount: '', note: '' });
  }
  async function saveCount() {
    const diff = counted - target;
    if (await submit(() => recordCash(d.ctx, { date: todayIso(), note: `Kassensturz: gezählt CHF ${chf(counted)}, Differenz CHF ${chf(diff)}`, amount: diff, type: 'difference' }))) setCounts({});
  }

  return (
    <>
      <div className="page-header"><div><h1>Kassabuch</h1><div className="muted">Bargeld in der Getränkekasse</div></div></div>
      <div className="kpis">
        <Kpi dark title="Kassenbestand Soll" value={`CHF ${chf(target)}`} />
        <Kpi title="Letzter Kassensturz" value={lastCount ? isoToCh(lastCount.date) : '–'} text={lastCount ? `Differenz CHF ${chf(lastCount.amount)}` : ''} />
        <Kpi title="Einträge" value={String(d.cashBook.length)} />
        <Kpi title="Gezählt" value={`CHF ${chf(counted)}`} text="im Kassensturz unten" />
      </div>
      <div className="columns">
        <section className="card stack">
          <h2>Buchungen</h2>
          <Table head={['Datum', 'Text', 'Betrag', 'Saldo']} right={[2, 3]}>
            {rows.map((c) => (
              <tr key={c.id}><td className="num">{isoToCh(c.date)}</td><td>{c.note}</td><td className="right num">{chf(c.amount)}</td><td className="right num">{chf(c.after)}</td></tr>
            ))}
          </Table>
          {d.cashBook.length === 0 && <div className="empty">Noch keine Einträge. Beginne mit dem Anfangsbestand.</div>}
        </section>
        {d.canEdit && (
          <div className="stack">
            <section className="card stack">
              <h2>Eintrag erfassen</h2>
              <label className="field">Art<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as CashEntryType })}>{TYPES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <div className="grid2">
                <label className="field">Betrag CHF<input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
                <label className="field">Datum<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
              </div>
              <label className="field">Text<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
              {error && <div className="error">{error}</div>}
              <button className="btn primary" disabled={busy} onClick={add}>Eintragen</button>
            </section>
            <section className="card stack">
              <h2>Kassensturz</h2>
              <div className="grid2" style={{ columnGap: 20 }}>
                {DENOMINATIONS.map((v) => (
                  <label key={v} className="row between">
                    <span>CHF {chf(v)}</span>
                    <input className="input" style={{ width: 80, textAlign: 'right' }} inputMode="numeric" aria-label={`Anzahl CHF ${chf(v)}`}
                      value={counts[v] ?? ''} onChange={(e) => setCounts({ ...counts, [v]: e.target.value })} />
                  </label>
                ))}
              </div>
              <div className="row between"><span>Gezählt</span><b className="num">CHF {chf(counted)}</b></div>
              <div className="row between"><span>Differenz zu Soll</span><b className="num">CHF {chf(counted - target)}</b></div>
              <button className="btn" disabled={busy || Object.values(counts).every((c) => !c)} onClick={saveCount}>Kassensturz speichern</button>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
