import { useMemo, useState } from 'react';
import { formatDate } from '../../lib/format';
import { qty, stock, type StockMap } from '../../lib/calc';
import { adjustDeposit, adjustStock, recordStocktake, transferStock } from '../../lib/actions';
import { useSubmit } from '../../lib/submit';
import { Dialog, Table } from '../../components/ui';
import { NumberInput } from '../../components/NumberInput';
import { chf } from '../../lib/format';
import { depositAmount, depositBalances, hasDeposit } from '../../lib/deposit';
import { useAdminData } from './data';

const REASONS = ['Bruch', 'Schwund', 'abgelaufen', 'Zählfehler', 'nicht erfasster Konsum', 'Anfangsbestand', 'Sonstiges'];
type DialogKind = 'adjustment' | 'transfer' | 'stocktake' | 'deposit' | null;

export default function Inventory() {
  const d = useAdminData();
  const locations = d.storageLocations.filter((l) => l.active);
  const multiple = locations.length > 1;
  const levels = useMemo(() => stock(d.stockMovements, d.transactions), [d.stockMovements, d.transactions]);
  const products = d.products.filter((p) => p.active);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const total = (productId: string) => locations.reduce((a, l) => a + qty(levels, productId, l.id), 0);
  const deposits = useMemo(() => depositBalances(d.depositMovements), [d.depositMovements]);
  const depositProducts = d.products.filter((p) => hasDeposit(p) || deposits.has(p.id));
  const stockOf = (productId: string) => [...(levels.get(productId)?.values() ?? [])].reduce((a, n) => a + n, 0);
  const depositTotal = [...deposits.values()].reduce((a, b) => a + b.amount, 0);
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
      {depositProducts.length > 0 && (
        <section className="card stack">
          <div className="row between"><h2>Leergut und Depot</h2>{d.canEdit && <button className="btn small" onClick={() => setDialog('deposit')}>Leergut anpassen</button>}</div>
          <div className="muted text-small">Leere Flaschen = Flaschen mit Depot minus voller Bestand. Depot beim Händler: CHF {chf(depositTotal)}</div>
          <Table head={['Produkt', 'Leere Flaschen', 'Gebinde', 'Depot CHF']} right={[1, 2, 3]}>
            {depositProducts.map((p) => {
              const b = deposits.get(p.id) ?? { bottles: 0, crates: 0, amount: 0 };
              return (
                <tr key={p.id}>
                  <td><b>{p.name}</b></td>
                  <td className="right num">{p.bottleDeposit ? b.bottles - stockOf(p.id) : '–'}</td>
                  <td className="right num">{b.crates}</td>
                  <td className="right num">{chf(b.amount)}</td>
                </tr>
              );
            })}
          </Table>
        </section>
      )}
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
      {dialog === 'deposit' && <DepositAdjustment onClose={() => setDialog(null)} levels={levels} />}
      {dialog === 'adjustment' && <Adjustment onClose={() => setDialog(null)} />}
      {dialog === 'transfer' && <Transfer onClose={() => setDialog(null)} levels={levels} />}
      {dialog === 'stocktake' && <Stocktake onClose={() => setDialog(null)} levels={levels} />}
    </>
  );
}

function DepositAdjustment({ onClose, levels }: { onClose: () => void; levels: StockMap }) {
  const d = useAdminData();
  const products = d.products.filter(hasDeposit);
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [empty, setEmpty] = useState(0);
  const [crates, setCrates] = useState(0);
  const { busy, error, setError, submit } = useSubmit();
  const product = products.find((p) => p.id === productId);

  async function save() {
    if (!product) return;
    const now = depositBalances(d.depositMovements).get(productId) ?? { bottles: 0, crates: 0, amount: 0 };
    const full = [...(levels.get(productId)?.values() ?? [])].reduce((a, n) => a + n, 0);
    const bottles = product.bottleDeposit ? empty + full - now.bottles : 0;
    const line = { productId, bottles, crates: crates - now.crates, amount: depositAmount(product, product.bottleDeposit ? empty + full : 0, crates) - now.amount };
    if (!line.bottles && !line.crates && !line.amount) { setError('Das entspricht schon dem aktuellen Stand.'); return; }
    if (await submit(() => adjustDeposit(d.ctx, line, 'Leergut gezählt'))) onClose();
  }

  return (
    <Dialog title="Leergut anpassen" onClose={onClose}>
      <div className="muted text-small">Für den Anfangsbestand oder nach einer Zählung. Die vollen Flaschen rechnet die App aus dem Inventar dazu.</div>
      <label className="field">Produkt<select value={productId} onChange={(e) => setProductId(e.target.value)}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="grid2">
        <label className="field">Leere Flaschen gezählt<NumberInput min={0} value={empty} onChange={setEmpty} /></label>
        <label className="field">Gebinde gezählt (voll und leer)<NumberInput min={0} value={crates} onChange={setCrates} /></label>
      </div>
      {error && <div className="error">{error}</div>}
      <button className="btn primary" disabled={busy || !product} onClick={save}>Übernehmen</button>
    </Dialog>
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
  const { busy, error, setError, submit } = useSubmit();
  async function save() {
    const n = parseInt(f.quantity, 10);
    if (!n) { setError('Menge angeben, z. B. -3 oder 24.'); return; }
    if (await submit(() => adjustStock(d.ctx, f.productId, f.locationId, n, f.reason))) onClose();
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
      <button className="btn primary" disabled={busy} onClick={save}>Buchen</button>
    </Dialog>
  );
}

function Transfer({ onClose, levels }: { onClose: () => void; levels: StockMap }) {
  const d = useAdminData();
  const locations = d.storageLocations.filter((l) => l.active);
  const [f, setF] = useState({ productId: d.products[0]?.id ?? '', from: locations[0]?.id ?? '', to: locations[1]?.id ?? '', quantity: '' });
  const { busy, error, setError, submit } = useSubmit();
  async function save() {
    const n = parseInt(f.quantity, 10);
    if (!n || n < 0 || f.from === f.to) { setError('Positive Menge und zwei verschiedene Orte angeben.'); return; }
    const from = locations.find((l) => l.id === f.from)!, to = locations.find((l) => l.id === f.to)!;
    if (await submit(() => transferStock(d.ctx, f.productId, n, from, to))) onClose();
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
      <button className="btn primary" disabled={busy} onClick={save}>Umlagern</button>
    </Dialog>
  );
}

function Stocktake({ onClose, levels }: { onClose: () => void; levels: StockMap }) {
  const d = useAdminData();
  const [locationId, setLocationId] = useState(d.storageLocations.find((l) => l.active)?.id ?? '');
  const [counted, setCounted] = useState<Record<string, string>>({});
  const { busy, error, setError, submit } = useSubmit();
  const products = d.products.filter((p) => p.active);
  async function save() {
    const entered = products.filter((p) => (counted[p.id] ?? '').trim() !== '');
    if (entered.some((p) => !/^\d+$/.test(counted[p.id].trim()))) { setError('Bitte nur ganze Zahlen ab 0 eintragen.'); return; }
    const differences = entered.map((p) => ({ productId: p.id, quantity: parseInt(counted[p.id], 10) - qty(levels, p.id, locationId) }));
    if (await submit(() => recordStocktake(d.ctx, locationId, differences))) onClose();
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
      <button className="btn primary" disabled={busy} onClick={save}>Inventur speichern</button>
    </Dialog>
  );
}
