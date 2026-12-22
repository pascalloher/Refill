import { Link } from 'react-router-dom';
import { useClub } from '../../lib/session';
import { chf, formatDate, formatTime, isoToCh } from '../../lib/format';
import { balancesByMember, qty, stock, timeMs } from '../../lib/calc';
import { Kpi, Table } from '../../components/ui';
import { memberName, transactionLabel, useAdminData } from './data';

export default function Overview() {
  const { club } = useClub();
  const d = useAdminData();
  const balances = balancesByMember(d.transactions);
  const values = [...balances.values()];
  const open = values.filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const credit = values.filter((x) => x < 0).reduce((a, b) => a - b, 0);
  const cash = d.cashBook.reduce((a, c) => a + c.amount, 0);
  const year = new Date().getFullYear();
  const consumption = d.transactions
    .filter((t) => (t.type === 'consumption' || t.type === 'reversal') && new Date(timeMs(t)).getFullYear() === year)
    .reduce((a, t) => a + t.amount, 0);
  const levels = stock(d.stockMovements, d.transactions);

  const todos: { tag: string; text: string; link: string }[] = [];
  for (const p of d.products.filter((x) => x.active)) {
    for (const l of d.storageLocations.filter((x) => x.active)) {
      const min = p.minStock?.[l.id] ?? 0;
      const current = qty(levels, p.id, l.id);
      if (min > 0 && current < min) todos.push({ tag: 'Nachschub', text: `${p.name} in ${l.name}: ${current} von mindestens ${min}`, link: 'inventory' });
    }
  }
  for (const p of d.purchases.filter((x) => x.status === 'draft')) todos.push({ tag: 'Prüfen', text: `Einkauf ${p.supplier} vom ${isoToCh(p.date)} ist ein Entwurf`, link: 'purchases' });
  for (const p of d.purchases.filter((x) => x.status === 'posted' && x.paymentMethod === 'private' && !x.reimbursed))
    todos.push({ tag: 'Auszahlen', text: `Rückerstattung CHF ${chf(p.total)} an ${p.paidBy || 'Einkäufer'} (${p.supplier}, ${isoToCh(p.date)})`, link: 'purchases' });
  if (club.debtLimit) {
    const over = [...balances.values()].filter((b) => b > club.debtLimit!).length;
    if (over) todos.push({ tag: 'Grenze', text: `${over} Mitglied(er) über CHF ${chf(club.debtLimit)}`, link: 'members' });
  }
  const recent = [...d.transactions].sort((a, b) => timeMs(b) - timeMs(a)).slice(0, 8);

  return (
    <>
      <div className="page-header"><div><h1>Übersicht</h1><div className="muted">{club.name}</div></div></div>
      <div className="kpis">
        <Kpi dark title="Offene Salden" value={`CHF ${chf(open)}`} text={`Guthaben CHF ${chf(credit)}`} />
        <Kpi title="Kassenbestand Soll" value={`CHF ${chf(cash)}`} text="laut Kassabuch" />
        <Kpi title={`Konsum ${year}`} value={`CHF ${chf(consumption)}`} text="ohne Helfertage" />
        <Kpi title="Mitglieder" value={String(d.members.filter((m) => m.active).length)} text="aktiv" />
      </div>
      <div className="columns">
        <section className="card stack">
          <h2>Zu erledigen</h2>
          {todos.length === 0 && <div className="muted">Nichts offen.</div>}
          {todos.map((t, i) => (
            <div key={i} className="row" style={{ borderBottom: '1px solid var(--line-soft)', paddingBottom: 10 }}>
              <span className="badge yellow">{t.tag}</span>
              <span style={{ flex: '1 1 200px' }}>{t.text}</span>
              <Link className="btn small" to={`../${t.link}`}>Öffnen</Link>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>Letzte Buchungen</h2>
          <Table head={['Zeit', 'Buchung', 'CHF']} right={[2]}>
            {recent.map((t) => {
              const at = new Date(timeMs(t));
              return (
                <tr key={t.id}>
                  <td className="num">{formatDate(at)} {formatTime(at)}</td>
                  <td>{memberName(d.members, t.memberId)} · {transactionLabel(t)}</td>
                  <td className="right num">{chf(t.amount)}</td>
                </tr>
              );
            })}
          </Table>
        </section>
      </div>
    </>
  );
}
