import { useState } from 'react';
import { collection, doc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { chf, toRappen } from '../../lib/format';
import type { Product } from '../../lib/types';
import { Bottle, Dialog, Table, tint } from '../../components/ui';
import { NumberInput } from '../../components/NumberInput';
import { useAdminData } from './data';
import { cleanText } from '../../lib/text';

const COLORS = ['#7A4A12', '#8A6A10', '#2B6CB0', '#C8102E', '#9E0B0F', '#141414', '#B08900', '#D9682A', '#1F6B3A', '#6B3FA0'];

export default function Products() {
  const d = useAdminData();
  const [open, setOpen] = useState<Product | null>(null);
  const create = (): Product => ({ id: doc(collection(db, `${d.base}/products`)).id, name: '', category: 'Mineral', price: 170, color: COLORS[2], active: true, sortOrder: d.products.length + 1, unit: 'Flasche', minStock: {} });
  return (
    <>
      <div className="page-header">
        <div><h1>Produkte & Preise</h1><div className="muted">Sortiment, Verkaufspreis und Mindestbestand</div></div>
        {d.canEdit && <button className="btn primary" onClick={() => setOpen(create())}>Produkt hinzufügen</button>}
      </div>
      <section className="card">
        <Table head={['', 'Produkt', 'Kategorie', 'Preis CHF', 'Aktiv']} right={[3]} optional={[2]}>
          {d.products.map((p) => (
            <tr key={p.id} className="clickable" onClick={() => setOpen(p)}>
              <td style={{ width: 44 }}><div style={{ width: 32, height: 40, borderRadius: 8, background: tint(p.color), display: 'flex', justifyContent: 'center', overflow: 'hidden' }}><div style={{ transform: 'scale(.4)', transformOrigin: 'top' }}><Bottle color={p.color} /></div></div></td>
              <td><b>{p.name}</b></td>
              <td className="optional">{p.category}</td>
              <td className="right num">{chf(p.price)}</td>
              <td>{p.active ? <span className="badge green">aktiv</span> : <span className="badge">inaktiv</span>}</td>
            </tr>
          ))}
        </Table>
        {d.products.length === 0 && <div className="empty">Noch keine Produkte. Lege zuerst das Sortiment an.</div>}
      </section>
      {open && <ProductDialog initial={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function ProductDialog({ initial, onClose }: { initial: Product; onClose: () => void }) {
  const d = useAdminData();
  const [p, setP] = useState(initial);
  const [price, setPrice] = useState(chf(initial.price));
  const [bottle, setBottle] = useState(chf(initial.bottleDeposit ?? 0));
  const [crate, setCrate] = useState(chf(initial.crateDeposit ?? 0));
  const [error, setError] = useState('');
  const locations = d.storageLocations.filter((l) => l.active);
  const categories = Array.from(new Set(['Bier/Saft', 'Mineral', ...d.products.map((x) => x.category)]));
  async function save() {
    const r = toRappen(price);
    if (!cleanText(p.name) || r === null || r < 0) { setError('Name und gültigen Preis angeben.'); return; }
    const bottleDeposit = toRappen(bottle || '0'), crateDeposit = toRappen(crate || '0');
    if (bottleDeposit === null || bottleDeposit < 0 || crateDeposit === null || crateDeposit < 0) { setError('Das Depot ist kein gültiger Betrag.'); return; }
    if (crateDeposit > 0 && !p.crateSize) { setError('Bitte angeben, wie viele Flaschen in ein Gebinde gehen.'); return; }
    const { id, ...rest } = { ...p, name: cleanText(p.name), price: r, bottleDeposit, crateDeposit, crateSize: p.crateSize ?? 0 };
    try { await setDoc(doc(db, `${d.base}/products/${id}`), rest); onClose(); } catch (e) { setError((e as Error).message); }
  }
  const ro = !d.canEdit;
  return (
    <Dialog title={initial.name || 'Produkt hinzufügen'} onClose={onClose}>
      <div className="grid2">
        <label className="field">Name<input disabled={ro} value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
        <label className="field">Preis CHF<input disabled={ro} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="field">Kategorie<input disabled={ro} list="categories" value={p.category} onChange={(e) => setP({ ...p, category: e.target.value })} /></label>
        <label className="field">Reihenfolge<input disabled={ro} inputMode="numeric" value={String(p.sortOrder)} onChange={(e) => setP({ ...p, sortOrder: parseInt(e.target.value, 10) || 0 })} /></label>
      </div>
      <datalist id="categories">{categories.map((k) => <option key={k} value={k} />)}</datalist>
      <div className="field"><span className="muted text-small">Farbe</span>
        <div className="row">{COLORS.map((c) => (
          <button key={c} disabled={ro} aria-label={`Farbe ${c}`} onClick={() => setP({ ...p, color: c })}
            style={{ width: 36, height: 36, borderRadius: '50%', background: c, border: 'none', cursor: 'pointer', boxShadow: p.color === c ? '0 0 0 3px var(--bg), 0 0 0 5px var(--text)' : 'none' }} />
        ))}</div>
      </div>
      <h2>Depot beim Händler</h2>
      <div className="grid2">
        <label className="field">Pro Flasche CHF<input disabled={ro} inputMode="decimal" value={bottle} onChange={(e) => setBottle(e.target.value)} /></label>
        <label className="field">Flaschen pro Gebinde<NumberInput disabled={ro} min={0} value={p.crateSize ?? 0} onChange={(n) => setP({ ...p, crateSize: n })} /></label>
        <label className="field">Pro leeres Gebinde CHF<input disabled={ro} inputMode="decimal" value={crate} onChange={(e) => setCrate(e.target.value)} /></label>
      </div>
      <div className="muted text-small">0 bedeutet kein Depot. Mitglieder sehen und zahlen es nicht.</div>
      <h2>Mindestbestand</h2>
      <div className="grid2">
        {locations.map((l) => (
          <label key={l.id} className="field">{locations.length > 1 ? l.name : 'Mindestbestand'}
            <input disabled={ro} inputMode="numeric" value={String(p.minStock?.[l.id] ?? 0)}
              onChange={(e) => setP({ ...p, minStock: { ...p.minStock, [l.id]: parseInt(e.target.value, 10) || 0 } })} />
          </label>
        ))}
      </div>
      <label className="check"><input type="checkbox" disabled={ro} checked={p.active} onChange={(e) => setP({ ...p, active: e.target.checked })} />In der App anzeigen</label>
      <div className="muted text-small">Preisänderungen gelten ab sofort. Bisherige Buchungen behalten ihren Preis.</div>
      {error && <div className="error">{error}</div>}
      {!ro && <button className="btn primary" onClick={save}>Speichern</button>}
    </Dialog>
  );
}
