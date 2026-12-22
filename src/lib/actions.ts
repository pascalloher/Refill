import {
  collection, deleteDoc, doc, runTransaction, serverTimestamp, setDoc, Timestamp, writeBatch, type Firestore, type WriteBatch
} from 'firebase/firestore';
import { isoToCh, todayIso } from './format';
import { UPLOAD_LIMITS, type UploadKind } from './limits';
import type { CashEntryType, DepositLine, DepositMovementType, DirectoryEntry, HelperDay, Member, PaymentMethod, PickupLocation, Product, Purchase, StockMovementType } from './types';

export interface Ctx { db: Firestore; base: string; uid: string; }

export class ActionError extends Error {}

// Regeln dürfen pro Batch höchstens 20 Dokumente nachschlagen
export const MAX_LOOKUPS_PER_BATCH = 15;
const MEMBERS_PER_BATCH = 7;

const newRef = (ctx: Ctx, coll: string) => doc(collection(ctx.db, `${ctx.base}/${coll}`));
const stamp = (ctx: Ctx) => ({ createdAt: serverTimestamp(), createdBy: ctx.uid });

function chunks<T>(list: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < list.length; i += size) result.push(list.slice(i, i + size));
  return result;
}

interface TreasurerEntry {
  type: 'payment' | 'carryover' | 'adjustment'; memberId: string; amount: number; note: string; date: string;
  method?: PaymentMethod; fee?: number;
}
interface StockEntry {
  type: StockMovementType; productId: string; storageLocationId: string; quantity: number; reason: string; purchaseId?: string;
}
export interface CashInput { date: string; note: string; amount: number; type: CashEntryType; }

const short = (text: string) => Array.from(text).slice(0, 200).join('');

function putTreasurerEntry(ctx: Ctx, batch: WriteBatch, entry: TreasurerEntry, id?: string) {
  const ref = id ? doc(ctx.db, `${ctx.base}/transactions/${id}`) : newRef(ctx, 'transactions');
  batch.set(ref, { ...entry, note: short(entry.note), ...stamp(ctx) });
}
function putCash(ctx: Ctx, batch: WriteBatch, entry: CashInput) {
  batch.set(newRef(ctx, 'cashBook'), { ...entry, note: short(entry.note), ...stamp(ctx) });
}
function putStock(ctx: Ctx, batch: WriteBatch, entry: StockEntry, id?: string) {
  const ref = id ? doc(ctx.db, `${ctx.base}/stockMovements/${id}`) : newRef(ctx, 'stockMovements');
  batch.set(ref, { ...entry, reason: short(entry.reason), ...stamp(ctx) });
}

function putDeposit(ctx: Ctx, batch: WriteBatch, type: DepositMovementType, line: DepositLine, reason: string, purchaseId?: string) {
  const ref = purchaseId ? doc(ctx.db, `${ctx.base}/depositMovements/${type}_${purchaseId}_${line.productId}`) : newRef(ctx, 'depositMovements');
  batch.set(ref, { ...line, type, reason: short(reason), ...(purchaseId ? { purchaseId } : {}), ...stamp(ctx) });
}

function mergeDeposits(lines: DepositLine[]): DepositLine[] {
  const merged = new Map<string, DepositLine>();
  for (const l of lines) {
    const m = merged.get(l.productId) ?? { productId: l.productId, bottles: 0, crates: 0, amount: 0 };
    merged.set(l.productId, { ...m, bottles: m.bottles + l.bottles, crates: m.crates + l.crates, amount: m.amount + l.amount });
  }
  return [...merged.values()].filter((l) => l.bottles || l.crates || l.amount);
}

export interface ConsumptionData {
  type: 'consumption'; memberId: string; productId: string; productName: string; quantity: number; price: number; amount: number;
  pickupLocationId: string; storageLocationId: string; helperDayId: string | null;
}

export function bookConsumption(ctx: Ctx, memberId: string, product: Product, location: PickupLocation, helperDay: HelperDay | null) {
  const ref = newRef(ctx, 'transactions');
  const data: ConsumptionData = {
    type: 'consumption', memberId, productId: product.id, productName: product.name, quantity: 1, price: product.price,
    amount: helperDay ? 0 : product.price, pickupLocationId: location.id, storageLocationId: location.storageLocationId,
    helperDayId: helperDay?.id ?? null
  };
  return { id: ref.id, data, done: setDoc(ref, { ...data, ...stamp(ctx), clientTime: Timestamp.now() }) };
}

export function reverseConsumption(ctx: Ctx, id: string, data: ConsumptionData) {
  return setDoc(doc(ctx.db, `${ctx.base}/transactions/reversal_${id}`), {
    ...data, type: 'reversal', reversalOf: id, quantity: -data.quantity, amount: -data.amount, ...stamp(ctx), clientTime: Timestamp.now()
  });
}

export function recordPayment(ctx: Ctx, p: {
  memberId: string; memberName: string; drinks: number; fee: number; method: PaymentMethod; date: string; note: string;
}) {
  const batch = writeBatch(ctx.db);
  putTreasurerEntry(ctx, batch, {
    type: 'payment', memberId: p.memberId, amount: -p.drinks, method: p.method, date: p.date, note: p.note, ...(p.fee > 0 ? { fee: p.fee } : {})
  });
  if (p.method === 'cash') {
    putCash(ctx, batch, { date: p.date, note: `Bareinnahme ${p.memberName}`, amount: p.drinks, type: 'income' });
    if (p.fee > 0) putCash(ctx, batch, { date: p.date, note: `Mitgliederbeitrag bar ${p.memberName}`, amount: p.fee, type: 'income' });
  }
  return batch.commit();
}

export function recordAdjustment(ctx: Ctx, memberId: string, amount: number, note: string) {
  const batch = writeBatch(ctx.db);
  putTreasurerEntry(ctx, batch, { type: 'adjustment', memberId, amount, note, date: todayIso() });
  return batch.commit();
}

export function recordCash(ctx: Ctx, entry: CashInput) {
  const batch = writeBatch(ctx.db);
  putCash(ctx, batch, entry);
  return batch.commit();
}

type Name = Pick<Member, 'lastName' | 'firstName' | 'active'>;
const nameOf = ({ lastName, firstName, active }: Name): Name => ({ lastName, firstName, active });
function putDirectory(ctx: Ctx, batch: WriteBatch, id: string, member: Name) {
  batch.set(doc(ctx.db, `${ctx.base}/directory/${id}`), nameOf(member));
}

// Legt fehlende oder veraltete Einträge im Namensverzeichnis an
export async function syncDirectory(ctx: Ctx, members: Member[], directory: DirectoryEntry[]) {
  const known = new Map(directory.map((d) => [d.id, JSON.stringify(nameOf(d))]));
  for (const part of chunks(members.filter((m) => known.get(m.id) !== JSON.stringify(nameOf(m))), 100)) {
    const batch = writeBatch(ctx.db);
    for (const m of part) putDirectory(ctx, batch, m.id, m);
    await batch.commit();
  }
}

export async function removeOwnAccess(db: Firestore, email: string, accesses: { clubId: string; memberId: string }[]) {
  for (const a of accesses) {
    const batch = writeBatch(db);
    batch.update(doc(db, `clubs/${a.clubId}/members/${a.memberId}`), { email: '', phone: '' });
    batch.delete(doc(db, `clubs/${a.clubId}/access/${email}`));
    await batch.commit();
  }
}

export function saveMember(ctx: Ctx, member: Omit<Member, 'id'>, id: string | undefined, previousEmail: string) {
  const batch = writeBatch(ctx.db);
  const ref = id ? doc(ctx.db, `${ctx.base}/members/${id}`) : newRef(ctx, 'members');
  batch.set(ref, member);
  putDirectory(ctx, batch, ref.id, member);
  if (previousEmail && (previousEmail !== member.email || !member.active)) batch.delete(doc(ctx.db, `${ctx.base}/access/${previousEmail}`));
  if (member.email && member.active) {
    batch.set(doc(ctx.db, `${ctx.base}/access/${member.email}`), { email: member.email, memberId: ref.id, role: member.role });
  }
  return batch.commit();
}

export interface ImportEntry { lastName: string; firstName: string; email: string; balance: number; existing?: Member; }

export const carryoverId = (cutoff: string, memberId: string) => `carryover_${cutoff}_${memberId}`;

export async function importBalances(ctx: Ctx, entries: ImportEntry[], cutoff: string, shortName: string, memberCount: number) {
  let counter = memberCount;
  for (const part of chunks(entries, MEMBERS_PER_BATCH)) {
    const batch = writeBatch(ctx.db);
    let ops = 0;
    for (const e of part) {
      let id = e.existing?.id;
      if (!e.existing) {
        const ref = newRef(ctx, 'members');
        id = ref.id;
        counter += 1;
        batch.set(ref, {
          lastName: e.lastName, firstName: e.firstName, email: e.email, phone: '', role: 'member', active: true,
          reference: `${shortName}-${String(counter).padStart(3, '0')}`, feeExempt: false
        });
        putDirectory(ctx, batch, id, { lastName: e.lastName, firstName: e.firstName, active: true });
        if (e.email) batch.set(doc(ctx.db, `${ctx.base}/access/${e.email}`), { email: e.email, memberId: id, role: 'member' });
        ops += 1;
      } else if (e.email && !e.existing.email && e.existing.active) {
        batch.update(doc(ctx.db, `${ctx.base}/members/${id}`), { email: e.email });
        batch.set(doc(ctx.db, `${ctx.base}/access/${e.email}`), { email: e.email, memberId: id, role: e.existing.role });
        ops += 1;
      }
      if (e.balance !== 0) {
        putTreasurerEntry(ctx, batch, {
          type: 'carryover', memberId: id!, amount: e.balance, note: `Übertrag per ${isoToCh(cutoff)}`, date: cutoff
        }, carryoverId(cutoff, id!));
        ops += 1;
      }
    }
    if (ops) await batch.commit();
  }
}

export function savePurchaseDraft(ctx: Ctx, purchase: Purchase) {
  const { id, ...data } = purchase;
  return setDoc(doc(ctx.db, `${ctx.base}/purchases/${id}`), { ...data, status: 'draft' });
}

export function postPurchase(ctx: Ctx, purchase: Purchase) {
  const { id, ...data } = purchase;
  const totals = new Map<string, { productId: string; storageLocationId: string; quantity: number }>();
  for (const i of purchase.items) {
    if (!i.productId || !i.storageLocationId) continue;
    const key = `${i.productId}_${i.storageLocationId}`;
    const entry = totals.get(key) ?? { productId: i.productId, storageLocationId: i.storageLocationId, quantity: 0 };
    entry.quantity += i.quantity;
    totals.set(key, entry);
  }
  const deposits = mergeDeposits(purchase.deposits ?? []), returns = mergeDeposits(purchase.returns ?? []);
  const lookups = new Set([
    ...[...totals.values()].flatMap((t) => [t.productId, t.storageLocationId]), ...[...deposits, ...returns].map((l) => l.productId)
  ]);
  if (lookups.size > MAX_LOOKUPS_PER_BATCH) {
    throw new ActionError('Der Einkauf enthält zu viele verschiedene Produkte. Bitte auf zwei Einkäufe aufteilen.');
  }
  const batch = writeBatch(ctx.db);
  batch.set(doc(ctx.db, `${ctx.base}/purchases/${id}`), { ...data, status: 'posted' });
  for (const [key, t] of totals) {
    if (t.quantity === 0) continue;
    putStock(ctx, batch, { type: 'purchase', ...t, reason: `${purchase.supplier} ${isoToCh(purchase.date)}`, purchaseId: id }, `purchase_${id}_${key}`);
  }
  const reason = `${purchase.supplier} ${isoToCh(purchase.date)}`;
  for (const l of deposits) putDeposit(ctx, batch, 'purchase', l, reason, id);
  for (const l of returns) putDeposit(ctx, batch, 'return', l, reason, id);
  if (purchase.paymentMethod === 'cash' && purchase.total !== 0) {
    putCash(ctx, batch, { date: purchase.date, note: `Einkauf ${purchase.supplier}`, amount: -purchase.total, type: 'expense' });
  }
  return batch.commit();
}

export function reimbursePurchase(ctx: Ctx, purchase: Purchase) {
  const batch = writeBatch(ctx.db);
  putCash(ctx, batch, {
    date: todayIso(), type: 'expense', amount: -purchase.total,
    note: `Rückerstattung Einkauf ${purchase.supplier} ${isoToCh(purchase.date)} an ${purchase.paidBy}`
  });
  batch.update(doc(ctx.db, `${ctx.base}/purchases/${purchase.id}`), { reimbursed: true });
  return batch.commit();
}

export const deletePurchaseDraft = (ctx: Ctx, id: string) => deleteDoc(doc(ctx.db, `${ctx.base}/purchases/${id}`));

export function adjustStock(ctx: Ctx, productId: string, storageLocationId: string, quantity: number, reason: string) {
  const batch = writeBatch(ctx.db);
  putStock(ctx, batch, { type: reason === 'Anfangsbestand' ? 'opening' : 'adjustment', productId, storageLocationId, quantity, reason });
  return batch.commit();
}

export function adjustDeposit(ctx: Ctx, line: DepositLine, reason: string) {
  const batch = writeBatch(ctx.db);
  putDeposit(ctx, batch, 'adjustment', line, reason);
  return batch.commit();
}

export function transferStock(ctx: Ctx, productId: string, quantity: number, from: { id: string; name: string }, to: { id: string; name: string }) {
  const batch = writeBatch(ctx.db);
  putStock(ctx, batch, { type: 'transfer', productId, storageLocationId: from.id, quantity: -quantity, reason: `nach ${to.name}` });
  putStock(ctx, batch, { type: 'transfer', productId, storageLocationId: to.id, quantity, reason: `von ${from.name}` });
  return batch.commit();
}

export async function recordStocktake(ctx: Ctx, storageLocationId: string, differences: { productId: string; quantity: number }[]) {
  for (const part of chunks(differences.filter((x) => x.quantity !== 0), MAX_LOOKUPS_PER_BATCH - 1)) {
    const batch = writeBatch(ctx.db);
    for (const x of part) putStock(ctx, batch, { type: 'stocktake', ...x, storageLocationId, reason: 'Inventurdifferenz' });
    await batch.commit();
  }
}

export async function announceUpload(ctx: Ctx, kind: UploadKind, size: number, contentType: string): Promise<string> {
  const day = String(Math.floor(Date.now() / 86400000));
  const uploadRef = newRef(ctx, 'uploads');
  await runTransaction(ctx.db, async (tx) => {
    const quotaRef = doc(ctx.db, `${ctx.base}/uploadQuota/${day}`);
    const quota = await tx.get(quotaRef);
    const bytes = (quota.data()?.bytes ?? 0) + size;
    const count = (quota.data()?.count ?? 0) + 1;
    if (bytes > UPLOAD_LIMITS.dailyBytes || count > UPLOAD_LIMITS.dailyCount) {
      throw new ActionError(`Das Tageslimit von ${UPLOAD_LIMITS.dailyCount} Dateien bzw. ${UPLOAD_LIMITS.dailyBytes / 1048576} MB ist erreicht. Bitte morgen wieder versuchen.`);
    }
    tx.set(quotaRef, { bytes, count, lastUploadId: uploadRef.id });
    tx.set(uploadRef, { kind, size, contentType, day, ...stamp(ctx) });
  });
  return uploadRef.id;
}

export interface NewClub {
  id: string; name: string; shortName: string; color: string; lastName: string; firstName: string; email: string; storage: string; pickup: string;
}

export function createClub(db: Firestore, c: NewClub) {
  const ctx: Ctx = { db, base: `clubs/${c.id}`, uid: '' };
  const batch = writeBatch(db);
  batch.set(doc(db, ctx.base), {
    name: c.name, shortName: c.shortName, color: c.color, debtLimit: 10000, undoMinutes: 5, membershipFees: false, createdAt: serverTimestamp()
  });
  const memberRef = newRef(ctx, 'members');
  batch.set(memberRef, {
    lastName: c.lastName, firstName: c.firstName, email: c.email, phone: '', role: 'treasurer', active: true,
    reference: `${c.shortName}-001`, feeExempt: false
  });
  putDirectory(ctx, batch, memberRef.id, { lastName: c.lastName, firstName: c.firstName, active: true });
  batch.set(doc(db, `${ctx.base}/access/${c.email}`), { email: c.email, memberId: memberRef.id, role: 'treasurer' });
  const storageRef = newRef(ctx, 'storageLocations');
  batch.set(storageRef, { name: c.storage, active: true });
  batch.set(newRef(ctx, 'pickupLocations'), { name: c.pickup, active: true, storageLocationId: storageRef.id });
  return batch.commit();
}
