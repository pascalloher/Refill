import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useClub } from '../lib/session';
import { useCollection } from '../lib/hooks';
import { chf } from '../lib/format';
import { balance } from '../lib/calc';
import type { HelperDay, Member, PickupLocation, Product, Transaction } from '../lib/types';
import { Bottle, Logo, tint } from '../components/ui';
import AppNav from '../components/AppNav';
import { compareText } from '../lib/text';

interface Entry { id: string; data: Record<string, unknown>; }
interface Group { product: Product; entries: Entry[]; amount: number; helperDay: boolean; memberId: string; }

export default function Capture() {
  const { club, access, clubId } = useClub();
  const base = `clubs/${clubId}`;
  const products = useCollection<Product>(`${base}/products`, [where('active', '==', true)], 'active').data
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || compareText(a.name, b.name));
  const locations = useCollection<PickupLocation>(`${base}/pickupLocations`, [where('active', '==', true)], 'active').data;
  const now = useMemo(() => Timestamp.now(), []);
  const helperDays = useCollection<HelperDay>(`${base}/helperDays`, [where('end', '>=', now)], 'open').data;
  const isHelper = access.role === 'helper' || access.role === 'treasurer';
  const members = useCollection<Member>(isHelper ? `${base}/members` : null, [where('active', '==', true)], 'active').data;

  const [memberId, setMemberId] = useState(access.memberId);
  const canSeeBalance = memberId === access.memberId || access.role === 'treasurer';
  const txs = useCollection<Transaction>(memberId && canSeeBalance ? `${base}/transactions` : null, [where('memberId', '==', memberId)], memberId).data;

  const storageKey = `refill.location.${clubId}`;
  const [locationId, setLocationId] = useState<string>(() => { try { return localStorage.getItem(storageKey) ?? ''; } catch { return ''; } });
  const location = locations.find((l) => l.id === locationId) ?? locations[0];
  useEffect(() => { if (location) try { localStorage.setItem(storageKey, location.id); } catch { } }, [location?.id]);

  const [category, setCategory] = useState('Alle');
  const [group, setGroup] = useState<Group | null>(null);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const timer = useRef<number>(0);
  useEffect(() => {
    const up = () => setOnline(true), down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  const nowMs = Date.now();
  const helperDay = helperDays.find((h) => h.start.toMillis() <= nowMs && h.end.toMillis() >= nowMs);
  const categories = ['Alle', ...Array.from(new Set(products.map((p) => p.category).filter(Boolean)))];
  const visible = products.filter((p) => category === 'Alle' || p.category === category);
  const open = balance(txs);
  const forOther = memberId !== access.memberId;
  const other = members.find((m) => m.id === memberId);

  function book(product: Product) {
    if (!location || !memberId) return;
    setError('');
    const ref = doc(collection(db, `${base}/transactions`));
    const amount = helperDay ? 0 : product.price;
    const data = {
      type: 'consumption', memberId, productId: product.id, productName: product.name,
      quantity: 1, price: product.price, amount,
      pickupLocationId: location.id, storageLocationId: location.storageLocationId, helperDayId: helperDay?.id ?? null
    };
    setDoc(ref, { ...data, createdAt: serverTimestamp(), clientTime: Timestamp.now(), createdBy: auth.currentUser!.uid })
      .catch((e) => setError(`Buchung abgelehnt: ${e.message}`));
    navigator.vibrate?.(30);
    setGroup((g) => g && g.product.id === product.id && g.memberId === memberId
      ? { ...g, entries: [...g.entries, { id: ref.id, data }], amount: g.amount + amount }
      : { product, entries: [{ id: ref.id, data }], amount, helperDay: !!helperDay, memberId });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setGroup(null), 8000);
  }

  function undo() {
    if (!group) return;
    const g = group;
    setGroup(null);
    for (const { id, data } of g.entries) {
      setDoc(doc(db, `${base}/transactions/reversal_${id}`), {
        ...data, type: 'reversal', reversalOf: id, quantity: -(data.quantity as number), amount: -(data.amount as number),
        createdAt: serverTimestamp(), clientTime: Timestamp.now(), createdBy: auth.currentUser!.uid
      }).catch((e) => setError(`Rückgängig nicht möglich: ${e.message}`));
    }
  }

  const countFor = (id: string) => (group && group.product.id === id ? group.entries.length : 0);

  return (
    <div className="app">
      <div className="app-content">
        <div className="header">
          <Logo club={club} />
          <div style={{ flex: 1 }}>
            <div className="muted text-small">{club.name}</div>
            <div style={{ fontWeight: 700, fontSize: 18 }}>{forOther ? `Für ${other?.firstName ?? ''} ${other?.lastName ?? ''}` : 'Getränk erfassen'}</div>
          </div>
          {locations.length > 1 && (
            <select className="input" style={{ width: 'auto', borderRadius: 22 }} aria-label="Bezugsort"
              value={location?.id} onChange={(e) => setLocationId(e.target.value)}>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
        </div>

        {isHelper && (
          <label className="field">Erfassen für
            <select value={memberId} onChange={(e) => { setMemberId(e.target.value); setGroup(null); }}>
              {access.memberId && <option value={access.memberId}>mich selbst</option>}
              {members.filter((m) => m.id !== access.memberId)
                .sort((a, b) => compareText(a.lastName, b.lastName) || compareText(a.firstName, b.firstName))
                .map((m) => <option key={m.id} value={m.id}>{m.lastName} {m.firstName}</option>)}
            </select>
          </label>
        )}

        {canSeeBalance && (
          <div className="balance-card">
            <div>
              <div className="label">{open < 0 ? 'Guthaben' : 'Offener Betrag'}</div>
              <div className="amount">CHF {chf(Math.abs(open))}</div>
            </div>
            {!forOther && <Link className="btn primary" to={`/c/${clubId}/account`}>Bezahlen</Link>}
          </div>
        )}

        {helperDay && (
          <div className="banner" role="status">
            <b>Heute Helfertag: {helperDay.occasion}</b><br />
            Getränke offeriert vom Verein. Bitte trotzdem jedes Getränk erfassen, damit das Inventar stimmt.
          </div>
        )}
        {!online && <div className="offline">● Offline – Buchungen werden übertragen, sobald wieder Empfang besteht.</div>}
        {error && <div className="error">{error}</div>}
        {!location && <div className="notice">Es ist noch kein Bezugsort eingerichtet.</div>}
        {!memberId && <div className="notice">Dein Zugang ist mit keinem Mitglied verknüpft.</div>}

        {categories.length > 2 && (
          <div className="row">
            {categories.map((c) => <button key={c} className={`chip${category === c ? ' on' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}
          </div>
        )}

        <div className="products">
          {visible.map((p) => (
            <button key={p.id} className="product" onClick={() => book(p)} disabled={!location || !memberId}
              aria-label={`${p.name} buchen, CHF ${chf(helperDay ? 0 : p.price)}`}>
              <div className="image" style={{ background: tint(p.color || '#888888') }}><Bottle color={p.color || '#888888'} /></div>
              <div className="bottom">
                <div>
                  <div style={{ fontWeight: 700 }}>{p.name}</div>
                  <div className="muted num text-small">CHF {chf(helperDay ? 0 : p.price)}</div>
                </div>
                <div className="plus" aria-hidden="true">+</div>
              </div>
              {countFor(p.id) > 0 && <div className="count">{countFor(p.id)}</div>}
            </button>
          ))}
        </div>
        {products.length === 0 && <div className="empty">Noch keine Produkte eingerichtet.</div>}
      </div>

      {group && (
        <div className="snack" role="status">
          <div><b>{group.entries.length}× {group.product.name}</b> · CHF {chf(group.amount)}{group.helperDay ? ' (offeriert)' : ''}</div>
          <button onClick={undo}>Rückgängig</button>
        </div>
      )}
      <AppNav />
    </div>
  );
}
