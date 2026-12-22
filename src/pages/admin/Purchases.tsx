import { useEffect, useState } from 'react';
import { collection, doc } from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { db, storage } from '../../lib/firebase';
import { uploadFile, UploadError } from '../../lib/upload';
import { useSubmit } from '../../lib/submit';
import { chf, isoToCh, todayIso, toRappen } from '../../lib/format';
import { ActionError, deletePurchaseDraft, postPurchase, reimbursePurchase, savePurchaseDraft } from '../../lib/actions';
import { depositAmount, depositFor, hasDeposit, sumDeposit } from '../../lib/deposit';
import type { DepositLine, Purchase, PurchaseItem } from '../../lib/types';
import { Dialog, Table } from '../../components/ui';
import { NumberInput } from '../../components/NumberInput';
import { useAdminData } from './data';
import { cleanText } from '../../lib/text';

const PAYMENT: [Purchase['paymentMethod'], string][] = [
  ['clubCard', 'Vereinskarte (Konto)'], ['cash', 'Bar aus der Kasse'], ['private', 'Privat bezahlt, Rückerstattung aus der Kasse']
];

export default function Purchases() {
  const d = useAdminData();
  const [open, setOpen] = useState<Purchase | null>(null);
  const { busy, error, submit } = useSubmit();

  function create() {
    setOpen({ id: doc(collection(db, `${d.base}/purchases`)).id, date: todayIso(), supplier: '', total: 0, paymentMethod: 'clubCard', paidBy: '', items: [], receiptPath: null, status: 'draft', reimbursed: false });
  }
  return (
    <>
      <div className="page-header">
        <div><h1>Einkäufe</h1><div className="muted">Belege, Positionen und Lagerort</div></div>
        {d.canEdit && <button className="btn primary" onClick={create}>Einkauf erfassen</button>}
      </div>
      {error && <div className="error">{error}</div>}
      <section className="card">
        <Table head={['Datum', 'Lieferant', 'Bezahlt', 'Total', 'Status', '']} right={[3]} optional={[2]}>
          {d.purchases.map((p) => {
            const pending = p.paymentMethod === 'private' && p.status === 'posted' && !p.reimbursed;
            return (
              <tr key={p.id} className="clickable" onClick={() => setOpen(p)}>
                <td className="num">{isoToCh(p.date)}</td>
                <td><b>{p.supplier}</b></td>
                <td className="optional">{PAYMENT.find((x) => x[0] === p.paymentMethod)?.[1].split(',')[0]}{p.paymentMethod === 'private' ? ` (${p.paidBy})` : ''}</td>
                <td className="right num">{chf(p.total)}</td>
                <td>
                  {p.status === 'draft' ? <span className="badge yellow">Entwurf</span> : <span className="badge green">verbucht</span>}
                  {pending && <span className="badge blue" style={{ marginLeft: 6 }}>Rückerstattung offen</span>}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  {d.canEdit && pending && <button className="btn small" disabled={busy} onClick={() => submit(() => reimbursePurchase(d.ctx, p))}>Aus Kasse auszahlen</button>}
                </td>
              </tr>
            );
          })}
        </Table>
        {d.purchases.length === 0 && <div className="empty">Noch keine Einkäufe.</div>}
      </section>
      {open && <PurchaseDialog initial={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function PurchaseDialog({ initial, onClose }: { initial: Purchase; onClose: () => void }) {
  const d = useAdminData();
  const [p, setP] = useState<Purchase>(initial);
  const [amounts, setAmounts] = useState(initial.items.map((i) => chf(i.amount)));
  const { busy, error, setError, submit } = useSubmit();
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const locked = p.status !== 'draft' || !d.canEdit;
  const locations = d.storageLocations.filter((l) => l.active);
  const product = (id: string | null) => d.products.find((x) => x.id === id);
  const draft = p.status === 'draft';
  const deposits = draft ? p.items.map((i) => depositFor(product(i.productId), i.quantity)).filter((l): l is DepositLine => !!l) : p.deposits ?? [];
  const returns = p.returns ?? [];
  const depositTotal = sumDeposit(deposits) + sumDeposit(returns);
  const total = p.items.reduce((a, i) => a + i.amount, 0) + depositTotal;
  const returnable = d.products.filter(hasDeposit);

  function setReturn(index: number, productId: string, bottles: number, crates: number) {
    const line = { productId, bottles: -bottles, crates: -crates, amount: -depositAmount(product(productId)!, bottles, crates) };
    setP((x) => ({ ...x, returns: (x.returns ?? []).map((r, i) => (i === index ? line : r)) }));
  }

  useEffect(() => {
    if (!p.receiptPath) { setReceiptUrl(null); return; }
    getDownloadURL(ref(storage, p.receiptPath)).then(setReceiptUrl).catch(() => setReceiptUrl(null));
  }, [p.receiptPath]);

  const setItem = (i: number, patch: Partial<PurchaseItem>) => setP({ ...p, items: p.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const addItem = () => {
    setP({ ...p, items: [...p.items, { productId: d.products[0]?.id ?? null, label: '', quantity: 1, amount: 0, storageLocationId: locations[0]?.id ?? null }] });
    setAmounts([...amounts, '']);
  };
  const removeItem = (i: number) => { setP({ ...p, items: p.items.filter((_, j) => j !== i) }); setAmounts(amounts.filter((_, j) => j !== i)); };

  async function upload(file: File) {
    setError(''); setUploading(true);
    try { const path = await uploadFile(d.ctx, 'receipt', file); setP((x) => ({ ...x, receiptPath: path })); }
    catch (e) { setError(e instanceof UploadError || e instanceof ActionError ? e.message : `Beleg konnte nicht hochgeladen werden: ${(e as Error).message}`); }
    finally { setUploading(false); }
  }

  async function save(post: boolean) {
    setError('');
    if (p.items.some((_, i) => toRappen(amounts[i] || '0') === null)) { setError('Ein Betrag ist keine gültige Zahl.'); return; }
    const x: Purchase = { ...p, total, deposits, returns, depositTotal, supplier: cleanText(p.supplier), paidBy: cleanText(p.paidBy), items: p.items.map((i) => ({ ...i, label: cleanText(i.label) })) };
    if (!cleanText(x.supplier) || (x.items.length === 0 && returns.length === 0)) { setError('Lieferant und mindestens eine Position oder Rückgabe angeben.'); return; }
    if (x.paymentMethod === 'private' && !cleanText(x.paidBy)) { setError('Bitte angeben, wer privat bezahlt hat.'); return; }
    if (x.items.some((i) => i.productId && (!Number.isInteger(i.quantity) || !i.storageLocationId))) { setError('Produktpositionen brauchen eine ganze Menge und einen Lagerort.'); return; }
    if (await submit(async () => (post ? postPurchase(d.ctx, x) : savePurchaseDraft(d.ctx, x)))) onClose();
  }
  async function discard() {
    if (!confirm('Diesen Entwurf löschen?')) return;
    if (await submit(() => deletePurchaseDraft(d.ctx, p.id))) onClose();
  }

  return (
    <Dialog title={initial.supplier ? `Einkauf ${initial.supplier} vom ${isoToCh(initial.date)}` : 'Einkauf erfassen'} onClose={onClose}>
      {p.status === 'posted' && <div className="notice">Dieser Einkauf ist verbucht und kann nicht mehr geändert werden. Korrekturen im Inventar buchen.</div>}
      <div className="grid2">
        <label className="field">Datum<input type="date" disabled={locked} value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} /></label>
        <label className="field">Lieferant<input disabled={locked} value={p.supplier} onChange={(e) => setP({ ...p, supplier: e.target.value })} /></label>
      </div>
      <label className="field">Bezahlt mit
        <select disabled={locked} value={p.paymentMethod} onChange={(e) => setP({ ...p, paymentMethod: e.target.value as Purchase['paymentMethod'] })}>
          {PAYMENT.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
      </label>
      {p.paymentMethod === 'private' && <label className="field">Bezahlt von<input disabled={locked} value={p.paidBy} onChange={(e) => setP({ ...p, paidBy: e.target.value })} /></label>}
      <div className="row">
        {receiptUrl && <a href={receiptUrl} target="_blank" rel="noreferrer">Beleg ansehen</a>}
        {!locked && <label className="btn small">{uploading ? 'Wird hochgeladen …' : 'Belegfoto hochladen'}<input type="file" accept="image/*,application/pdf" disabled={uploading} hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>}
      </div>
      <h2>Positionen</h2>
      {p.items.map((item, i) => (
        <div key={i} className="card flat stack" style={{ gap: 8, padding: 12 }}>
          <div className="grid2">
            <label className="field">Produkt
              <select disabled={locked} value={item.productId ?? ''} onChange={(e) => setItem(i, { productId: e.target.value || null })}>
                {d.products.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                <option value="">Pfand / Sonstiges (ohne Lager)</option>
              </select>
            </label>
            {item.productId ? (
              locations.length > 1 ? (
                <label className="field">Lagerort
                  <select disabled={locked} value={item.storageLocationId ?? ''} onChange={(e) => setItem(i, { storageLocationId: e.target.value })}>
                    {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>
              ) : <div />
            ) : <label className="field">Bezeichnung<input disabled={locked} value={item.label} onChange={(e) => setItem(i, { label: e.target.value })} /></label>}
            <label className="field">Menge (Stück, Rückgabe negativ)<NumberInput disabled={locked} value={item.quantity} onChange={(n) => setItem(i, { quantity: n })} /></label>
            <label className="field">{hasDeposit(product(item.productId)) ? 'Betrag ohne Depot CHF' : 'Betrag CHF'}<input disabled={locked} inputMode="decimal" value={amounts[i] ?? ''}
              onChange={(e) => { const next = [...amounts]; next[i] = e.target.value; setAmounts(next); setItem(i, { amount: toRappen(e.target.value) ?? 0 }); }} /></label>
          </div>
          {draft && <DepositHint line={depositFor(product(item.productId), item.quantity)} />}
          {!locked && <button className="btn small" onClick={() => removeItem(i)}>Position entfernen</button>}
        </div>
      ))}
      {!locked && <button className="btn small" onClick={addItem}>Position hinzufügen</button>}
      {(returnable.length > 0 || returns.length > 0) && <h2>Leergut zurückgegeben</h2>}
      {returns.map((r, i) => (
        <div key={i} className="card flat stack" style={{ gap: 8, padding: 12 }}>
          <label className="field">Produkt
            <select disabled={locked} value={r.productId} onChange={(e) => setReturn(i, e.target.value, -r.bottles, -r.crates)}>
              {d.products.filter((x) => hasDeposit(x) || x.id === r.productId).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </label>
          <div className="grid2">
            <label className="field">Leere Flaschen<NumberInput disabled={locked} min={0} value={Math.abs(r.bottles)} onChange={(n) => setReturn(i, r.productId, n, Math.abs(r.crates))} /></label>
            <label className="field">Leere Gebinde<NumberInput disabled={locked} min={0} value={Math.abs(r.crates)} onChange={(n) => setReturn(i, r.productId, Math.abs(r.bottles), n)} /></label>
          </div>
          <div className="row between"><span className="muted text-small">Gutschrift CHF {chf(Math.abs(r.amount))}</span>
            {!locked && <button className="btn small" onClick={() => setP({ ...p, returns: returns.filter((_, j) => j !== i) })}>Rückgabe entfernen</button>}</div>
        </div>
      ))}
      {!locked && returnable.length > 0 && (
        <button className="btn small" onClick={() => setP({ ...p, returns: [...returns, { productId: returnable[0].id, bottles: 0, crates: 0, amount: 0 }] })}>Leergut hinzufügen</button>
      )}
      {depositTotal !== 0 && <div className="row between"><span>davon Depot</span><span className="num">CHF {chf(depositTotal)}</span></div>}
      <div className="row between" style={{ fontSize: 18 }}><span>Total</span><b className="num">CHF {chf(total)}</b></div>
      {error && <div className="error">{error}</div>}
      {!locked && (
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {initial.supplier && <button className="btn" onClick={discard}>Entwurf löschen</button>}
          <button className="btn" disabled={busy || uploading} onClick={() => save(false)}>Als Entwurf speichern</button>
          <button className="btn primary" disabled={busy || uploading} onClick={() => save(true)}>Freigeben und einlagern</button>
        </div>
      )}
    </Dialog>
  );
}

function DepositHint({ line }: { line: DepositLine | null }) {
  if (!line) return null;
  const parts = [line.bottles && `${line.bottles} Flaschen`, line.crates && `${line.crates} Gebinde`].filter(Boolean).join(', ');
  return <div className="muted text-small">Depot CHF {chf(line.amount)} ({parts})</div>;
}
