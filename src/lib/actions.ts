import { addDoc, collection, doc, serverTimestamp, writeBatch, type WriteBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { CashEntryType, PaymentMethod, StockMovementType } from './types';

const stamp = () => ({ createdAt: serverTimestamp(), createdBy: auth.currentUser!.uid });

function write(path: string, data: Record<string, unknown>, batch?: WriteBatch) {
  if (batch) { batch.set(doc(collection(db, path)), data); return Promise.resolve(); }
  return addDoc(collection(db, path), data);
}

export function addTreasurerEntry(clubPath: string, d: {
  type: 'payment' | 'carryover' | 'adjustment'; memberId: string; amount: number; note: string; date: string;
  method?: PaymentMethod; fee?: number;
}, batch?: WriteBatch) {
  const data: Record<string, unknown> = { type: d.type, memberId: d.memberId, amount: d.amount, note: d.note, date: d.date, ...stamp() };
  if (d.method) data.method = d.method;
  if (d.fee) data.fee = d.fee;
  return write(`${clubPath}/transactions`, data, batch);
}

export function addCashEntry(clubPath: string, d: { date: string; note: string; amount: number; type: CashEntryType }, batch?: WriteBatch) {
  return write(`${clubPath}/cashBook`, { ...d, ...stamp() }, batch);
}

export function addStockMovement(clubPath: string, d: {
  type: StockMovementType; productId: string; storageLocationId: string; quantity: number; reason: string; purchaseId?: string;
}, batch?: WriteBatch) {
  return write(`${clubPath}/stockMovements`, { ...d, ...stamp() }, batch);
}

export const newBatch = () => writeBatch(db);
