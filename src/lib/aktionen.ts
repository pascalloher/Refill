import { addDoc, collection, doc, serverTimestamp, writeBatch, type WriteBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import type { KassaTyp, LagerTyp } from './types';

const wer = () => ({ zeit: serverTimestamp(), erfasstVon: auth.currentUser!.uid });

export function kassierBuchung(p: string, d: {
  typ: 'zahlung' | 'uebertrag' | 'korrektur'; mitgliedId: string; betrag: number; text: string; datum: string;
  art?: 'twint' | 'bar' | 'bank'; beitrag?: number;
}, batch?: WriteBatch) {
  const daten: Record<string, unknown> = { typ: d.typ, mitgliedId: d.mitgliedId, betrag: d.betrag, text: d.text, datum: d.datum, ...wer() };
  if (d.art) daten.art = d.art;
  if (d.beitrag) daten.beitrag = d.beitrag;
  if (batch) { batch.set(doc(collection(db, `${p}/buchungen`)), daten); return Promise.resolve(); }
  return addDoc(collection(db, `${p}/buchungen`), daten);
}

export function kassabuchung(p: string, d: { datum: string; text: string; betrag: number; typ: KassaTyp }, batch?: WriteBatch) {
  const daten = { ...d, ...wer() };
  if (batch) { batch.set(doc(collection(db, `${p}/kassabuch`)), daten); return Promise.resolve(); }
  return addDoc(collection(db, `${p}/kassabuch`), daten);
}

export function lagerbewegung(p: string, d: { typ: LagerTyp; produktId: string; lagerortId: string; menge: number; grund: string; einkaufId?: string }, batch?: WriteBatch) {
  const daten = { ...d, ...wer() };
  if (batch) { batch.set(doc(collection(db, `${p}/lagerbewegungen`)), daten); return Promise.resolve(); }
  return addDoc(collection(db, `${p}/lagerbewegungen`), daten);
}

export const neuerBatch = () => writeBatch(db);
