import { useMemo, useState } from 'react';
import { readSheet } from 'read-excel-file/browser';
import { useClub } from '../../lib/session';
import { chf, formatDate, isoToCh, toRappen } from '../../lib/format';
import { balancesByMember, timeMs, withRunningBalance } from '../../lib/calc';
import { carryoverId, importBalances, recordAdjustment, saveMember } from '../../lib/actions';
import { parseBalanceSheet, type BalanceRow } from '../../lib/balanceSheet';
import { useSubmit } from '../../lib/submit';
import type { Member, Role } from '../../lib/types';
import { Dialog, Table } from '../../components/ui';
import { transactionLabel, useAdminData } from './data';
import { cleanText, fold, isValidEmail, normalizeEmail, sameText } from '../../lib/text';

const ROLES: [Role, string][] = [['member', 'Mitglied'], ['helper', 'Helfer'], ['treasurer', 'Kassier'], ['auditor', 'Revisor']];
type Draft = Omit<Member, 'id'> & { id?: string };
const EMPTY: Draft = { lastName: '', firstName: '', email: '', phone: '', role: 'member', active: true, reference: '', feeExempt: false };

export default function Members() {
  const { club } = useClub();
  const d = useAdminData();
  const balances = useMemo(() => balancesByMember(d.transactions), [d.transactions]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<Member | null>(null);
  const [importing, setImporting] = useState(false);

  const list = d.members.filter((m) => {
    const b = balances.get(m.id) ?? 0;
    if (filter === 'open' && b <= 0) return false;
    if (filter === 'credit' && b >= 0) return false;
    if (filter === 'inactive' && m.active) return false;
    if (filter !== 'inactive' && filter !== 'all' && !m.active) return false;
    return fold(`${m.lastName} ${m.firstName} ${m.email} ${m.reference}`).includes(fold(search.trim()));
  });
  const totalOpen = [...balances.values()].filter((x) => x > 0).reduce((a, b) => a + b, 0);

  return (
    <>
      <div className="page-header">
        <div><h1>Mitglieder</h1><div className="muted">{d.members.filter((m) => m.active).length} aktiv · offen CHF {chf(totalOpen)}</div></div>
        {d.canEdit && (
          <div className="row">
            <button className="btn" onClick={() => setImporting(true)}>Salden importieren</button>
            <button className="btn primary" onClick={() => setEditing({ ...EMPTY, reference: `${club.shortName}-${String(d.members.length + 1).padStart(3, '0')}` })}>Mitglied hinzufügen</button>
          </div>
        )}
      </div>
      <div className="row">
        {[['all', 'Alle'], ['open', 'Offener Betrag'], ['credit', 'Guthaben'], ['inactive', 'Inaktiv']].map(([k, t]) => (
          <button key={k} className={`chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{t}</button>
        ))}
        <input className="input" style={{ flex: '1 1 220px', borderRadius: 22 }} placeholder="Suchen" aria-label="Mitglieder suchen" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <section className="card">
        <Table head={['Mitglied', 'Rolle', 'Saldo CHF', 'E-Mail', 'Referenz']} right={[2]} optional={[1, 3, 4]}>
          {list.map((m) => {
            const b = balances.get(m.id) ?? 0;
            return (
              <tr key={m.id} className="clickable" onClick={() => setDetail(m)}>
                <td><b>{m.lastName} {m.firstName}</b> {!m.active && <span className="badge">inaktiv</span>}</td>
                <td className="optional">{ROLES.find((r) => r[0] === m.role)?.[1]}</td>
                <td className="right num"><b>{chf(b)}</b> {club.debtLimit && b > club.debtLimit ? <span className="badge yellow">über Grenze</span> : b < 0 ? <span className="badge green">Guthaben</span> : null}</td>
                <td className="optional">{m.email || <span className="muted">ohne Login</span>}</td>
                <td className="optional">{m.reference}</td>
              </tr>
            );
          })}
        </Table>
        {list.length === 0 && <div className="empty">Keine Mitglieder gefunden.</div>}
      </section>

      {detail && <MemberDetail member={detail} onClose={() => setDetail(null)} onEdit={() => { setEditing(detail); setDetail(null); }} />}
      {editing && <MemberForm initial={editing} onClose={() => setEditing(null)} />}
      {importing && <BalanceImport onClose={() => setImporting(false)} />}
    </>
  );
}

function MemberForm({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const d = useAdminData();
  const [m, setM] = useState(initial);
  const { club } = useClub();
  const { busy, error, setError, submit } = useSubmit();
  const set = (k: keyof Member, v: unknown) => setM({ ...m, [k]: v });

  async function save() {
    const email = normalizeEmail(m.email);
    if (email && !isValidEmail(email)) { setError('Bitte eine gültige E-Mail-Adresse angeben.'); return; }
    if (email && d.members.some((x) => x.email === email && x.id !== m.id)) { setError('Diese E-Mail gehört schon einem anderen Mitglied.'); return; }
    const member = {
      lastName: cleanText(m.lastName), firstName: cleanText(m.firstName), email, phone: cleanText(m.phone), role: m.role,
      active: m.active, reference: cleanText(m.reference), feeExempt: m.feeExempt
    };
    if (await submit(() => saveMember(d.ctx, member, m.id, initial.email ? normalizeEmail(initial.email) : ''))) onClose();
  }

  return (
    <Dialog title={m.id ? 'Mitglied bearbeiten' : 'Mitglied hinzufügen'} onClose={onClose}>
      <div className="grid2">
        <label className="field">Name<input maxLength={80} value={m.lastName} onChange={(e) => set('lastName', e.target.value)} /></label>
        <label className="field">Vorname<input maxLength={80} value={m.firstName} onChange={(e) => set('firstName', e.target.value)} /></label>
      </div>
      <label className="field">E-Mail (für die Anmeldung, leer = ohne App)<input type="email" value={m.email} onChange={(e) => set('email', e.target.value)} /></label>
      <div className="grid2">
        <label className="field">Telefon<input maxLength={40} value={m.phone} onChange={(e) => set('phone', e.target.value)} /></label>
        <label className="field">Referenz für Zahlungen<input maxLength={40} value={m.reference} onChange={(e) => set('reference', e.target.value)} /></label>
      </div>
      <label className="field">Rolle
        <select value={m.role} onChange={(e) => set('role', e.target.value)}>{ROLES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
      </label>
      <label className="check"><input type="checkbox" checked={m.active} onChange={(e) => set('active', e.target.checked)} />Aktiv</label>
      {club.membershipFees && <label className="check"><input type="checkbox" checked={m.feeExempt} onChange={(e) => set('feeExempt', e.target.checked)} />Vom Mitgliederbeitrag befreit</label>}
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy || !cleanText(m.lastName)} onClick={save}>Speichern</button>
    </Dialog>
  );
}

function MemberDetail({ member, onClose, onEdit }: { member: Member; onClose: () => void; onEdit: () => void }) {
  const d = useAdminData();
  const history = withRunningBalance(d.transactions.filter((t) => t.memberId === member.id));
  const current = history[0]?.after ?? 0;
  const [adj, setAdj] = useState({ amount: '', note: '' });
  const { busy, error, setError, submit } = useSubmit();

  async function addAdjustment() {
    const r = toRappen(adj.amount);
    if (r === null || r === 0 || !cleanText(adj.note)) { setError('Betrag und Begründung angeben. Positiv erhöht den offenen Betrag.'); return; }
    if (await submit(() => recordAdjustment(d.ctx, member.id, r, cleanText(adj.note)))) setAdj({ amount: '', note: '' });
  }

  return (
    <Dialog title={`${member.lastName} ${member.firstName}`} onClose={onClose}>
      <div className="grid2">
        <div className="card flat"><div className="muted text-small">Saldo</div><div className="num" style={{ fontSize: 22, fontWeight: 900 }}>CHF {chf(current)}</div></div>
        <div className="card flat"><div className="muted text-small">Referenz</div><div style={{ fontSize: 18, fontWeight: 700 }}>{member.reference || '–'}</div></div>
      </div>
      <div className="muted text-small">{member.email || 'ohne Login'} {member.phone && `· ${member.phone}`}</div>
      {d.canEdit && <button className="btn" onClick={onEdit}>Bearbeiten</button>}
      {d.canEdit && (
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Korrektur buchen</summary>
          <div className="stack" style={{ marginTop: 10 }}>
            <div className="grid2">
              <label className="field">Betrag CHF (+ erhöht offen)<input inputMode="decimal" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} /></label>
              <label className="field">Begründung<input value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} /></label>
            </div>
            {error && <div className="error">{error}</div>}
            <button className="btn" disabled={busy} onClick={addAdjustment}>Korrektur buchen</button>
          </div>
        </details>
      )}
      <h2>Verlauf</h2>
      <Table head={['Datum', 'Buchung', 'CHF', 'Saldo']} right={[2, 3]}>
        {history.map((t) => (
          <tr key={t.id}>
            <td className="num">{formatDate(new Date(timeMs(t)))}</td>
            <td>{transactionLabel(t)}</td>
            <td className="right num">{chf(t.amount)}</td>
            <td className="right num">{chf(t.after)}</td>
          </tr>
        ))}
      </Table>
    </Dialog>
  );
}

function BalanceImport({ onClose }: { onClose: () => void }) {
  const d = useAdminData();
  const { club } = useClub();
  const [parsed, setParsed] = useState<BalanceRow[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [cutoff, setCutoff] = useState(`${new Date().getFullYear() - (new Date().getMonth() < 6 ? 1 : 0)}-12-31`);
  const { busy, error, setError, submit } = useSubmit();

  async function read(file: File) {
    setError(''); setParsed([]); setProblems([]);
    if (file.size > 10 * 1024 * 1024) { setError('Die Datei darf höchstens 10 MB gross sein.'); return; }
    try {
      const result = parseBalanceSheet(await readSheet(file));
      setParsed(result.rows); setProblems(result.errors);
    } catch (e) { setError(`Datei konnte nicht gelesen werden: ${(e as Error).message}`); }
  }

  const rows = parsed.map((r) => {
    const existing = d.members.find((m) => sameText(m.lastName, r.lastName) && sameText(m.firstName, r.firstName));
    const done = !!existing && d.transactions.some((t) => t.id === carryoverId(cutoff, existing.id));
    return { ...r, existing, done };
  });
  const conflicts = rows
    .filter((r) => r.email && d.members.some((m) => m.email === r.email && m.id !== r.existing?.id))
    .map((r) => `${r.lastName} ${r.firstName}: Die E-Mail-Adresse gehört schon einem anderen Mitglied.`);
  const blocked = [...problems, ...conflicts];
  const pending = rows.filter((r) => !r.done);
  const total = pending.reduce((a, r) => a + r.balance, 0);

  async function apply() {
    if (await submit(() => importBalances(d.ctx, pending, cutoff, club.shortName, d.members.length))) onClose();
  }

  return (
    <Dialog title="Salden importieren" onClose={onClose}>
      <div className="muted text-small">Excel-Datei mit den Spalten <b>Name</b>, <b>Vorname</b>, <b>E-Mail</b> (optional) und <b>Saldo</b> (offener Betrag, Guthaben negativ). Neue Mitglieder werden angelegt. Bei bestehenden wird der Saldo gebucht und eine fehlende E-Mail ergänzt.</div>
      <input type="file" accept=".xlsx" aria-label="Excel-Datei wählen" disabled={busy} onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      <label className="field">Stichtag<input type="date" required disabled={busy} value={cutoff} onChange={(e) => setCutoff(e.target.value)} /></label>
      {blocked.length > 0 && (
        <div className="error">Bitte in der Datei korrigieren und neu wählen:{blocked.map((x) => <div key={x}>{x}</div>)}</div>
      )}
      {rows.length > 0 && (
        <>
          <div>{pending.length} zu buchen · Summe CHF {chf(total)} · {pending.filter((r) => !r.existing).length} neue Mitglieder</div>
          {pending.length < rows.length && <div className="notice">{rows.length - pending.length} Mitglied(er) haben schon einen Übertrag per {isoToCh(cutoff)} und werden übersprungen.</div>}
          <Table head={['Name', 'E-Mail', 'Saldo', '']} right={[2]}>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>{r.lastName} {r.firstName}</td><td>{r.email}</td><td className="right num">{chf(r.balance)}</td>
                <td>{r.done ? <span className="badge green">schon gebucht</span> : r.existing ? <span className="badge">vorhanden</span> : <span className="badge blue">neu</span>}</td>
              </tr>
            ))}
          </Table>
          <button className="btn primary" disabled={busy || blocked.length > 0 || pending.length === 0 || !cutoff} onClick={apply}>{busy ? 'Wird gebucht …' : 'Übernehmen'}</button>
        </>
      )}
      {error && <div className="error">{error}</div>}
    </Dialog>
  );
}
