import { useState } from 'react';
import writeXlsxFile from 'write-excel-file/browser';
import { useClub } from '../../lib/session';
import { chf, formatDate, todayIso } from '../../lib/format';
import { balancesByMember, qty, stock, timeMs } from '../../lib/calc';
import { purchaseCost } from '../../lib/deposit';
import { Kpi, Table } from '../../components/ui';
import { memberName, useAdminData } from './data';

type Cell = string | number | null;
const bold = (t: string) => ({ value: t, fontWeight: 'bold' as const });
const francs = (rappen: number) => Math.round(rappen) / 100;

export default function Reports() {
  const { club } = useClub();
  const d = useAdminData();
  const years = Array.from(new Set(d.transactions.map((t) => new Date(timeMs(t)).getFullYear()))).sort((a, b) => b - a);
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const [error, setError] = useState('');
  const inYear = (ms: number) => new Date(ms).getFullYear() === year;

  const consumption = d.transactions.filter((t) => (t.type === 'consumption' || t.type === 'reversal') && inYear(timeMs(t))).reduce((a, t) => a + t.amount, 0);
  const helper = d.transactions.filter((t) => t.helperDayId && inYear(timeMs(t))).reduce((a, t) => a + (t.price ?? 0) * (t.quantity ?? 0), 0);
  const payments = d.transactions.filter((t) => t.type === 'payment' && (t.date ?? '').startsWith(String(year))).reduce((a, t) => a - t.amount, 0);
  const purchases = d.purchases.filter((p) => p.status === 'posted' && p.date.startsWith(String(year))).reduce((a, p) => a + purchaseCost(p), 0);
  const deposit = d.depositMovements.reduce((a, m) => a + m.amount, 0);
  const balances = balancesByMember(d.transactions);
  const outstanding = [...balances.values()].reduce((a, b) => a + b, 0);

  async function exportFile(kind: 'balances' | 'transactions' | 'inventory' | 'all') {
    setError('');
    const balanceRows: Cell[][] = d.members.map((m) => [m.lastName, m.firstName, m.email, m.reference, francs(balances.get(m.id) ?? 0)]);
    const transactionRows: Cell[][] = [...d.transactions].sort((a, b) => timeMs(a) - timeMs(b)).map((t) => [
      formatDate(new Date(timeMs(t))), memberName(d.members, t.memberId), t.type, t.productName ?? t.note ?? '', t.quantity ?? null, francs(t.amount),
      d.pickupLocations.find((l) => l.id === t.pickupLocationId)?.name ?? '', t.helperDayId ? 'ja' : ''
    ]);
    const levels = stock(d.stockMovements, d.transactions);
    const inventoryRows: Cell[][] = d.products.map((p) => [p.name, ...d.storageLocations.map((l) => qty(levels, p.id, l.id))]);
    const sheet = (name: string, head: string[], rows: Cell[][]) => ({ sheet: name, data: [head.map(bold), ...rows.map((r) => r.map((v) => ({ value: v })))] });
    const sheets = {
      balances: sheet('Salden', ['Name', 'Vorname', 'E-Mail', 'Referenz', 'Saldo CHF'], balanceRows),
      transactions: sheet('Buchungen', ['Datum', 'Mitglied', 'Typ', 'Text', 'Menge', 'Betrag CHF', 'Bezugsort', 'Helfertag'], transactionRows),
      inventory: sheet('Inventar', ['Produkt', ...d.storageLocations.map((l) => l.name)], inventoryRows)
    };
    const selection = kind === 'all' ? Object.values(sheets) : [sheets[kind]];
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await writeXlsxFile(selection as any).toFile(`${club.shortName}-${kind}-${todayIso()}.xlsx`);
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <>
      <div className="page-header">
        <div><h1>Berichte & Export</h1><div className="muted">Jahresrechnung der Getränkekasse</div></div>
        <select className="input" style={{ width: 'auto' }} aria-label="Jahr" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {(years.length ? years : [year]).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <div className="kpis">
        <Kpi dark title={`Konsum ${year}`} value={`CHF ${chf(consumption)}`} text="verrechnet an Mitglieder" />
        <Kpi title="Zahlungen" value={`CHF ${chf(payments)}`} text="Getränkeanteil" />
        <Kpi title="Einkäufe" value={`CHF ${chf(purchases)}`} text="ohne Depot" />
        <Kpi title="Helfertage" value={`CHF ${chf(helper)}`} text="offeriert vom Verein" />
      </div>
      <div className="columns">
        <section className="card stack">
          <h2>Jahresrechnung {year}</h2>
          <Table head={['Position', 'CHF']} right={[1]}>
            <tr><td>Konsum verrechnet</td><td className="right num">{chf(consumption)}</td></tr>
            <tr><td>Einkäufe (ohne Depot)</td><td className="right num">{chf(-purchases)}</td></tr>
            <tr><td><b>Ergebnis Getränkekasse</b></td><td className="right num"><b>{chf(consumption - purchases)}</b></td></tr>
            <tr><td>Getränke offeriert an Helfertagen (Kosten Verein)</td><td className="right num">{chf(helper)}</td></tr>
            <tr><td>Depot beim Händler heute</td><td className="right num">{chf(deposit)}</td></tr>
            <tr><td>Ausstehende Salden heute (alle Jahre)</td><td className="right num">{chf(outstanding)}</td></tr>
          </Table>
        </section>
        <section className="card stack">
          <h2>Export nach Excel</h2>
          <button className="btn" onClick={() => exportFile('balances')}>Salden aller Mitglieder</button>
          <button className="btn" onClick={() => exportFile('transactions')}>Alle Buchungen</button>
          <button className="btn" onClick={() => exportFile('inventory')}>Inventar je Lagerort</button>
          <button className="btn primary" onClick={() => exportFile('all')}>Alles in einer Datei</button>
          {error && <div className="error">{error}</div>}
        </section>
      </div>
    </>
  );
}
