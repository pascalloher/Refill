import { useState } from 'react';
import { collection, doc, setDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, formatDate, formatTime, todayIso } from '../../lib/format';
import { Table } from '../../components/ui';
import { useAdminData } from './data';
import { cleanText, cleanMultiline } from '../../lib/text';

export default function HelperDays() {
  const d = useAdminData();
  const [f, setF] = useState({ date: todayIso(), from: '08:00', to: '17:00', occasion: '', message: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const stats = (id: string) => {
    const list = d.transactions.filter((t) => t.helperDayId === id);
    return {
      count: list.reduce((a, t) => a + (t.quantity ?? 0), 0),
      value: list.reduce((a, t) => a + (t.price ?? 0) * (t.quantity ?? 0), 0)
    };
  };
  const suggestion = `Am ${f.date.split('-').reverse().join('.')} ist Helfertag${f.occasion ? ` (${f.occasion})` : ''}. Die Getränke offeriert der Verein. Bitte erfasse trotzdem jedes Getränk in der App wie gewohnt, damit das Inventar stimmt. Verrechnet wird dir nichts.`;

  async function create() {
    setError(''); setInfo('');
    const start = new Date(`${f.date}T${f.from}`), end = new Date(`${f.date}T${f.to}`);
    if (!cleanText(f.occasion) || !(end > start)) { setError('Anlass und eine gültige Zeit angeben.'); return; }
    try {
      await setDoc(doc(collection(db, `${d.base}/helperDays`)), { occasion: cleanText(f.occasion), start: Timestamp.fromDate(start), end: Timestamp.fromDate(end), message: cleanMultiline(f.message) || suggestion });
      setInfo('Helfertag angelegt. Die Mitteilung kannst du kopieren und an die Mitglieder senden.');
      setF({ ...f, occasion: '', message: '' });
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <>
      <div className="page-header"><div><h1>Helfertage</h1><div className="muted">Getränke auf Kosten des Vereins</div></div></div>
      <div className="columns">
        <section className="card stack">
          <h2>Helfertage</h2>
          <Table head={['Datum', 'Anlass', 'Zeit', 'Getränke', 'Kosten Verein']} right={[3, 4]} optional={[2]}>
            {d.helperDays.map((h) => {
              const s = stats(h.id);
              return (
                <tr key={h.id}>
                  <td className="num">{formatDate(h.start.toDate())}</td>
                  <td><b>{h.occasion}</b></td>
                  <td className="optional num">{formatTime(h.start.toDate())}–{formatTime(h.end.toDate())}</td>
                  <td className="right num">{s.count}</td>
                  <td className="right num">{chf(s.value)}</td>
                </tr>
              );
            })}
          </Table>
          {d.helperDays.length === 0 && <div className="empty">Noch keine Helfertage.</div>}
        </section>
        {d.canEdit && (
          <section className="card stack">
            <h2>Helfertag anlegen</h2>
            <div className="grid2">
              <label className="field">Datum<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
              <label className="field">Anlass<input value={f.occasion} onChange={(e) => setF({ ...f, occasion: e.target.value })} /></label>
              <label className="field">Von<input type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
              <label className="field">Bis<input type="time" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
            </div>
            <label className="field">Mitteilung an die Mitglieder<textarea rows={5} value={f.message || suggestion} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
            <button className="btn small" onClick={() => navigator.clipboard?.writeText(f.message || suggestion)}>Mitteilung kopieren</button>
            {error && <div className="error">{error}</div>}
            {info && <div className="notice">{info}</div>}
            <button className="btn primary" onClick={create}>Helfertag anlegen</button>
          </section>
        )}
      </div>
    </>
  );
}
