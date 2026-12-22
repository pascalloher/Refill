import { Link } from 'react-router-dom';
import { signOutAndClear } from '../lib/signOut';
import { where } from 'firebase/firestore';
import { useClub, useSession } from '../lib/session';
import { useCollection, useDocument } from '../lib/hooks';
import { chf, formatDayTitle, formatTime } from '../lib/format';
import { balance, timeMs, withRunningBalance } from '../lib/calc';
import type { Member, PickupLocation, Transaction } from '../lib/types';
import AppNav from '../components/AppNav';
import { VersionInfo } from '../components/VersionInfo';
import { DeleteAccount } from '../components/DeleteAccount';
import { ThemeSwitch } from '../components/ThemeSwitch';

const METHOD: Record<string, string> = { twint: 'TWINT', cash: 'bar', bank: 'Bank' };

const label = (t: Transaction) => {
  switch (t.type) {
    case 'consumption': return `${t.quantity}× ${t.productName}`;
    case 'reversal': return `Rückgängig: ${Math.abs(t.quantity ?? 1)}× ${t.productName}`;
    case 'payment': return `Zahlung ${METHOD[t.method ?? ''] ?? ''}`;
    case 'carryover': return 'Übertrag';
    default: return t.note || 'Korrektur';
  }
};

export default function Account() {
  const { club, access, clubId } = useClub();
  const { accesses, operator } = useSession();
  const base = `clubs/${clubId}`;
  const member = useDocument<Member>(access.memberId ? `${base}/members/${access.memberId}` : null).data;
  const txs = useCollection<Transaction>(access.memberId ? `${base}/transactions` : null, [where('memberId', '==', access.memberId)], access.memberId).data;
  const locations = useCollection<PickupLocation>(`${base}/pickupLocations`).data;
  const open = balance(txs);
  const history = withRunningBalance(txs);

  const days: { title: string; rows: typeof history }[] = [];
  for (const t of history) {
    const title = formatDayTitle(new Date(timeMs(t)));
    if (days.length === 0 || days[days.length - 1].title !== title) days.push({ title, rows: [] });
    days[days.length - 1].rows.push(t);
  }
  const reference = member?.reference || `${club.shortName}-${access.memberId.slice(0, 6).toUpperCase()}`;

  return (
    <div className="app">
      <div className="app-content">
        <div className="row between">
          <h1>Mein Konto</h1>
          <button className="btn small" onClick={() => signOutAndClear()}>Abmelden</button>
        </div>
        <div className="balance-card" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
          <div className="label">{open < 0 ? 'Guthaben' : 'Offener Betrag'}</div>
          <div className="amount">CHF {chf(Math.abs(open))}</div>
          {club.debtLimit && open > club.debtLimit ? (
            <div style={{ color: 'var(--warn-on-dark)', fontSize: 14 }}>Bitte begleiche deinen offenen Betrag, er liegt über CHF {chf(club.debtLimit)}.</div>
          ) : null}
        </div>

        <div className="card stack">
          <h2>Bezahlen mit TWINT</h2>
          <div className="grid2">
            <div className="card flat"><div className="muted text-small">TWINT an</div><div style={{ fontWeight: 700 }}>{club.twint || 'beim Kassier erfragen'}</div></div>
            <div className="card flat"><div className="muted text-small">Mitteilung</div><div style={{ fontWeight: 700 }}>{reference}</div></div>
          </div>
          {open > 0 && (
            <button className="btn primary" onClick={() => navigator.clipboard?.writeText(chf(open).replaceAll("'", ''))}>
              Betrag CHF {chf(open)} kopieren
            </button>
          )}
          <div className="muted text-small">Mit der Mitteilung kann der Kassier deine Zahlung deinem Konto zuordnen. Sie erscheint hier, sobald er sie verbucht hat.</div>
        </div>

        <div className="stack" style={{ gap: 6 }}>
          <h2>Verlauf</h2>
          {days.length === 0 && <div className="empty">Noch keine Buchungen.</div>}
          {days.map((d) => (
            <div key={d.title}>
              <div className="history-day">{d.title}</div>
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                {d.rows.map((t) => (
                  <div key={t.id} className="history-row">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 500 }}>{label(t)}</div>
                      <div className="muted text-small">
                        {locations.find((l) => l.id === t.pickupLocationId)?.name ?? (t.type !== 'adjustment' ? t.note ?? '' : '')}
                        {t.type === 'consumption' || t.type === 'reversal' ? ` · ${formatTime(new Date(timeMs(t)))}` : ''}
                        {t.helperDayId ? ' · Helfertag' : ''}
                        {t.createdAt === null ? ' · wird übertragen' : ''}
                      </div>
                    </div>
                    <div className="num" style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 700 }}>{t.amount > 0 ? '−' : t.amount < 0 ? '+' : ''}{chf(Math.abs(t.amount))}</div>
                      <div className="muted text-small">{t.after < 0 ? 'Guthaben' : 'Offen'} {chf(Math.abs(t.after))}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {(accesses.length > 1 || operator) && <Link className="btn full" to="/">Verein wechseln</Link>}
        <section className="card stack" style={{ gap: 10 }}>
          <h2>Darstellung</h2>
          <ThemeSwitch />
          <div className="muted text-small">«Automatisch» folgt der Einstellung von Gerät und Browser. Die Wahl gilt nur auf diesem Gerät.</div>
        </section>
        <section className="card stack" style={{ gap: 10 }}>
          <h2>Datenschutz</h2>
          {club.contact && <div className="muted text-small">Kontakt deines Vereins: {club.contact}</div>}
          <Link to="/privacy">Welche Daten gespeichert werden</Link>
          <DeleteAccount openAmount={open} />
        </section>
        <div style={{ padding: '8px 4px' }}><VersionInfo /></div>
      </div>
      <AppNav />
    </div>
  );
}
