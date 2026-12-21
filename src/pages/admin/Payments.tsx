import { useState } from 'react';
import { writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, isoToCh, todayIso, toRappen } from '../../lib/format';
import { balancesByMember } from '../../lib/calc';
import { addCashEntry, addTreasurerEntry } from '../../lib/actions';
import type { PaymentMethod } from '../../lib/types';
import { Table } from '../../components/ui';
import { memberName, useAdminData } from './data';
import { cleanText } from '../../lib/text';

const METHODS: [PaymentMethod, string][] = [['twint', 'TWINT'], ['cash', 'Bar'], ['bank', 'Bank / Vereinskonto']];

export default function Payments() {
  const d = useAdminData();
  const balances = balancesByMember(d.transactions);
  const [f, setF] = useState({ memberId: '', amount: '', fee: '', method: 'twint' as PaymentMethod, date: todayIso(), note: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const payments = d.transactions.filter((t) => t.type === 'payment').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const open = f.memberId ? balances.get(f.memberId) ?? 0 : 0;

  async function save() {
    setError(''); setInfo('');
    const total = toRappen(f.amount);
    const fee = f.fee ? toRappen(f.fee) : 0;
    if (!f.memberId || total === null || total <= 0 || fee === null || fee < 0 || fee >= total) {
      setError('Mitglied und einen positiven Betrag angeben. Der Beitragsanteil muss kleiner als der Betrag sein.'); return;
    }
    const drinks = total - fee;
    const name = memberName(d.members, f.memberId);
    const batch = writeBatch(db);
    await addTreasurerEntry(d.base, {
      type: 'payment', memberId: f.memberId, amount: -drinks, method: f.method, date: f.date,
      note: cleanText(f.note) || `Zahlung ${METHODS.find((m) => m[0] === f.method)![1]}`, fee: fee || undefined
    }, batch);
    if (f.method === 'cash') await addCashEntry(d.base, { date: f.date, note: `Bareinnahme ${name}`, amount: drinks, type: 'income' }, batch);
    try {
      await batch.commit();
      setInfo(`CHF ${chf(drinks)} für ${name} verbucht${fee ? `, CHF ${chf(fee)} als Beitrag ausgewiesen` : ''}.`);
      setF({ ...f, amount: '', fee: '', note: '' });
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <>
      <div className="page-header"><div><h1>Zahlungen</h1><div className="muted">TWINT, Bar und Bank</div></div></div>
      <div className="columns">
        {d.canEdit && (
          <section className="card stack">
            <h2>Zahlung erfassen</h2>
            <label className="field">Mitglied
              <select value={f.memberId} onChange={(e) => setF({ ...f, memberId: e.target.value })}>
                <option value="">Bitte wählen</option>
                {d.members.map((m) => <option key={m.id} value={m.id}>{m.lastName} {m.firstName} ({chf(balances.get(m.id) ?? 0)})</option>)}
              </select>
            </label>
            {f.memberId && <div className="muted text-small">Offener Betrag: CHF {chf(open)}</div>}
            <div className="grid2">
              <label className="field">Betrag CHF<input inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
              <label className="field">davon Mitgliederbeitrag<input inputMode="decimal" placeholder="0.00" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
              <label className="field">Art<select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PaymentMethod })}>{METHODS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
              <label className="field">Datum<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            </div>
            <label className="field">Bemerkung<input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
            {error && <div className="error">{error}</div>}
            {info && <div className="notice">{info}</div>}
            <button className="btn primary" onClick={save}>Zahlung verbuchen</button>
            <div className="muted text-small">Bar-Zahlungen werden zusätzlich als Einnahme ins Kassabuch eingetragen.</div>
          </section>
        )}
        <section className="card stack">
          <h2>Erfasste Zahlungen</h2>
          <Table head={['Datum', 'Mitglied', 'Art', 'Getränke', 'Beitrag']} right={[3, 4]} optional={[2, 4]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="num">{p.date ? isoToCh(p.date) : ''}</td>
                <td>{memberName(d.members, p.memberId)}</td>
                <td className="optional">{METHODS.find((m) => m[0] === p.method)?.[1]}</td>
                <td className="right num">{chf(-p.amount)}</td>
                <td className="right num optional">{p.fee ? chf(p.fee) : ''}</td>
              </tr>
            ))}
          </Table>
          {payments.length === 0 && <div className="empty">Noch keine Zahlungen.</div>}
        </section>
      </div>
    </>
  );
}
