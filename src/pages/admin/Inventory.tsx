import { useMemo, useState } from 'react';
import { writeBatch } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { formatDate } from '../../lib/format';
import { qty, stock, type StockMap } from '../../lib/calc';
import { addStockMovement } from '../../lib/actions';
import { Dialog, Table } from '../../components/ui';
import { useAdminData } from './data';

const REASONS = ['Bruch', 'Schwund', 'abgelaufen', 'Zählfehler', 'nicht erfasster Konsum', 'Anfangsbestand', 'Sonstiges'];
type DialogKind = 'adjustment' | 'transfer' | 'stocktake' | null;

export default function Inventory() {
  const d = useAdminData();
  const locations = d.storageLocations.filter((l) => l.active);
  const multiple = locations.length > 1;
  const levels = useMemo(() => stock(d.stockMovements, d.transactions), [d.stockMovements, d.transactions]);
  const products = d.products.filter((p) => p.active);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const total = (productId: string) => locations.reduce((a, l) => a + qty(levels, productId, l.id), 0);
  const corrections = d.stockMovements.filter((m) => m.type === 'stocktake' || m.type === 'adjustment')
    .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0)).slice(0, 30);

  const cell = (productId: string, locationId: string) => {
    const n = qty(levels, productId, locationId);
    const min = d.products.find((p) => p.id === productId)?.minStock?.[locationId] ?? 0;
    return <><b>{n}</b>{min > 0 && <span className="muted text-small"> / {min}</span>}{min > 0 && n < min && <> <span className="badge red">Nachschub</span></>}</>;
  };

  return (
    <>
      <div className="page-header">
        <div><h1>Inventar</h1><div className="muted">{multiple ? locations.map((l) => l.name).join(', ') : 'Bestand'}</div></div>
        {d.canEdit && (
          <div className="row">
            <button className="btn" onClick={() => setDialog('adjustment')}>Korrektur buchen</button>
            {multiple && <button className="btn" onClick={() => setDialog('transfer')}>Umlagerung</button>}
            <button className="btn primary" onClick={() => setDialog('stocktake')}>Inventur</button>
          </div>
        )}
      </div>
      <section className="card stack">
        <div className="muted text-small">Ist-Bestand / Mindestbestand. Der Bestand ergibt sich aus Einkäufen, Konsum und Korrekturen.</div>
        <Table head={['Produkt', ...(multiple ? locations.map((l) => l.name) : ['Bestand']), ...(multiple ? ['Total'] : [])]}
          right={multiple ? [...locations.map((_, i) => i + 1), locations.length + 1] : [1]}>
          {products.map((p) => (
            <tr key={p.id}>
              <td><b>{p.name}</b></td>
              {(multiple ? locations : locations.slice(0, 1)).map((l) => <td key={l.id} className="right num">{cell(p.id, l.id)}</td>)}
              {multiple && <td className="right num">{total(p.id)}</td>}
            </tr>
          ))}
        </Table>
      </section>
      <section className="card stack">
        <h2>Korrekturen und Inventurdifferenzen</h2>
        <Table head={['Datum', ...(multiple ? ['Lagerort'] : []), 'Produkt', 'Menge', 'Grund']} right={[multiple ? 3 : 2]}>
          {corrections.map((m) => (
            <tr key={m.id}>
              <td className="num">{m.createdAt ? formatDate(m.createdAt.toDate()) : ''}</td>
              {multiple && <td>{d.storageLocations.find((l) => l.id === m.storageLocationId)?.name}</td>}
              <td>{d.products.find((p) => p.id === m.productId)?.name}</td>
              <td className="right num">{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
              <td>{m.reason}</td>
            </tr>
          ))}
        </Table>
        {corrections.length === 0 && <div className="empty">Noch keine Korrekturen.</div>}
      </section>
      {dialog === 'adjustment' && <Adjustment onClose={() => setDialog(null)} />}
      {dialog === 'transfer' && <Transfer onClose={() => setDialog(null)} levels={levels} />}
      {dialog === 'stocktake' && <Stocktake onClose={() => setDialog(null)} levels={levels} />}
    </>
  );
}

function LocationSelect({ value, onChange, label = 'Lagerort' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const d = useAdminData();
  const locations = d.storageLocations.filter((l) => l.active);
  if (locations.length < 2) return null;
  return <label className="field">{label}<select value={value} onChange={(e) => onChange(e.target.value)}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>;
}

function ProductSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const d = useAdminData();
  return <label className="field">Produkt<select value={value} onChange={(e) => onChange(e.target.value)}>{d.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>;
}

function Adjustment({ onClose }: { onClose: () => void }) {
  const d = useAdminData();
  const [f, setF] = useState({ productId: d.products[0]?.id ?? '', locationId: d.storageLocations.find((l) => l.active)?.id ?? '', quantity: '', reason: REASONS[0] });
  const [error, setError] = useState('');
  async function save() {
    const n = parseInt(f.quantity, 10);
    if (!n) { setError('Menge angeben, z. B. -3 oder 24.'); return; }
    try {
      await addStockMovement(d.base, { type: f.reason === 'Anfangsbestand' ? 'opening' : 'adjustment', productId: f.productId, storageLocationId: f.locationId, quantity: n, reason: f.reason });
      onClose();
    } catch (e) { setError((e as Error).message); }
  }
  return (
    <Dialog title="Korrektur buchen" onClose={onClose}>
      <ProductSelect value={f.productId} onChange={(v) => setF({ ...f, productId: v })} />
      <LocationSelect value={f.locationId} onChange={(v) => setF({ ...f, locationId: v })} />
      <div className="grid2">
        <label className="field">Menge (+/−)<input inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></label>
        <label className="field">Grund<select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>{REASONS.map((r) => <option key={r}>{r}</option>)}</select></label>
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" onClick={save}>Buchen</button>
    </Dialog>
  );
}

function Transfer({ onClose, levels }: { onClose: () => void; levels: StockMap }) {
  const d = useAdminData();
  const locations = d.storageLocations.filter((l) => l.active);
  const [f, setF] = useState({ productId: d.products[0]?.id ?? '', from: locations[0]?.id ?? '', to: locations[1]?.id ?? '', quantity: '' });
  const [error, setError] = useState('');
  async function save() {
    const n = parseInt(f.quantity, 10);
    if (!n || n < 0 || f.from === f.to) { setError('Positive Menge und zwei verschiedene Orte angeben.'); return; }
    const batch = writeBatch(db);
    const fromName = locations.find((l) => l.id === f.from)!.name, toName = locations.find((l) => l.id === f.to)!.name;
    await addStockMovement(d.base, { type: 'transfer', productId: f.productId, storageLocationId: f.from, quantity: -n, reason: `nach ${toName}` }, batch);
    await addStockMovement(d.base, { type: 'transfer', productId: f.productId, storageLocationId: f.to, quantity: n, reason: `von ${fromName}` }, batch);
    try { await batch.commit(); onClose(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Dialog title="Umlagerung" onClose={onClose}>
      <ProductSelect value={f.productId} onChange={(v) => setF({ ...f, productId: v })} />
      <div className="grid2">
        <LocationSelect label="Von" value={f.from} onChange={(v) => setF({ ...f, from: v })} />
        <LocationSelect label="Nach" value={f.to} onChange={(v) => setF({ ...f, to: v })} />
      </div>
      <div className="muted text-small">Im Ausgangsort vorhanden: {qty(levels, f.productId, f.from)}</div>
      <label className="field">Menge<input inputMode="numeric" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} /></label>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" onClick={save}>Umlagern</button>
    </Dialog>
  );
}

function Stocktake({ onClose, levels }: { onClose: () => void; levels: StockMap }) {
  const d = useAdminData();
  const [locationId, setLocationId] = useState(d.storageLocations.find((l) => l.active)?.id ?? '');
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const products = d.products.filter((p) => p.active);
  async function save() {
    const batch = writeBatch(db);
    let changes = 0;
    for (const p of products) {
      const t = counted[p.id];
      if (t === undefined || t === '') continue;
      const diff = (parseInt(t, 10) || 0) - qty(levels, p.id, locationId);
      if (diff !== 0) { await addStockMovement(d.base, { type: 'stocktake', productId: p.id, storageLocationId: locationId, quantity: diff, reason: 'Inventurdifferenz' }, batch); changes++; }
    }
    try { if (changes) await batch.commit(); onClose(); } catch (e) { setError((e as Error).message); }
  }
  return (
    <Dialog title="Inventur" onClose={onClose}>
      <LocationSelect value={locationId} onChange={setLocationId} />
      <div className="muted text-small">Gezählte Menge eintragen. Leere Felder werden nicht verändert. Die Differenz zum Soll wird als Inventurdifferenz gebucht.</div>
      <Table head={['Produkt', 'Soll', 'Gezählt']} right={[1]}>
        {products.map((p) => (
          <tr key={p.id}>
            <td>{p.name}</td>
            <td className="right num">{qty(levels, p.id, locationId)}</td>
            <td><input className="input" style={{ width: 90 }} inputMode="numeric" aria-label={`Gezählt ${p.name}`} value={counted[p.id] ?? ''} onChange={(e) => setCounted({ ...counted, [p.id]: e.target.value })} /></td>
          </tr>
        ))}
      </Table>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" onClick={save}>Inventur speichern</button>
    </Dialog>
  );
}
