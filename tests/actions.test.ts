// Führt die Schreibfunktionen der App gegen die echten Regeln aus (Emulator): npm run test:rules
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc, type Firestore } from 'firebase/firestore';
import {
  ActionError, adjustDeposit, adjustStock, announceUpload, bookConsumption, carryoverId, createClub, deletePurchaseDraft, importBalances, postPurchase,
  recordAdjustment, recordCash, recordPayment, recordStocktake, reimbursePurchase, removeOwnAccess, reverseConsumption, saveMember, savePurchaseDraft,
  syncDirectory, transferStock, type Ctx, type ImportEntry
} from '../src/lib/actions';
import { stock, qty } from '../src/lib/calc';
import { depositBalances, depositFor, purchaseCost } from '../src/lib/deposit';
import type { DepositMovement, DirectoryEntry, HelperDay, Member, PickupLocation, Product, Purchase, StockMovement, Transaction } from '../src/lib/types';

let env: RulesTestEnvironment;
const C = 'clubs/mfgo';
const people = { anna: 'member', helga: 'helper', kurt: 'treasurer', rita: 'auditor' } as const;
type Name = keyof typeof people;

const dbOf = (uid: string, email: string) => env.authenticatedContext(uid, { email, email_verified: true }).firestore() as unknown as Firestore;
const ctx = (n: Name): Ctx => ({ db: dbOf(`u-${n}`, `${n}@example.ch`), base: C, uid: `u-${n}` });
const operator = () => dbOf('u-op', 'op@example.ch');

const PRODUCT: Product = { id: 'p0', name: 'Produkt 0', category: 'Mineral', price: 170, color: '#2B6CB0', active: true, sortOrder: 0, unit: 'Flasche', minStock: {} };
const LOCATION: PickupLocation = { id: 'platz', name: 'Platz', active: true, storageLocationId: 'kuehl' };
const hour = 3600e3;
const helperDay = (id: string, from: number, to: number): HelperDay => ({
  id, occasion: 'Platzpflege', message: '', start: Timestamp.fromMillis(Date.now() + from), end: Timestamp.fromMillis(Date.now() + to)
});

async function all<T>(coll: string): Promise<T[]> {
  const snap = await getDocs(collection(ctx('kurt').db, `${C}/${coll}`));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
}
const purchase = (extra: Partial<Purchase> = {}): Purchase => ({
  id: 'einkauf1', date: '2026-12-20', supplier: 'Landi', total: 4080, paymentMethod: 'cash', paidBy: '', receiptPath: null, status: 'draft', reimbursed: false,
  items: [{ productId: 'p0', label: '', quantity: 24, amount: 4080, storageLocationId: 'kuehl' }], ...extra
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-refill-actions',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 }
  });
});
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore() as unknown as Firestore;
    await setDoc(doc(f, C), { name: 'Modellfluggruppe Oberriet', shortName: 'MFGO', color: '#E30613' });
    await setDoc(doc(f, 'operators/u-op'), { name: 'Op' });
    for (const [n, role] of Object.entries(people)) {
      await setDoc(doc(f, `${C}/members/m-${n}`), { lastName: n, firstName: '', email: `${n}@example.ch`, phone: '', role, active: true, reference: '', feeExempt: false });
      await setDoc(doc(f, `${C}/access/${n}@example.ch`), { email: `${n}@example.ch`, memberId: `m-${n}`, role });
    }
    await setDoc(doc(f, `${C}/members/m-alt`), { lastName: 'Alt', firstName: '', email: '', phone: '', role: 'member', active: false, reference: '', feeExempt: false });
    const { id: _, ...product } = PRODUCT;
    for (let i = 0; i < 40; i++) await setDoc(doc(f, `${C}/products/p${i}`), { ...product, name: `Produkt ${i}` });
    await setDoc(doc(f, `${C}/storageLocations/kuehl`), { name: 'Kühlschrank', active: true });
    await setDoc(doc(f, `${C}/storageLocations/keller`), { name: 'Keller', active: true });
    await setDoc(doc(f, `${C}/pickupLocations/platz`), { name: 'Platz', active: true, storageLocationId: 'kuehl' });
  });
});

describe('Konsum', () => {
  it('buchen und rückgängig machen', async () => {
    const booking = bookConsumption(ctx('anna'), 'm-anna', PRODUCT, LOCATION, null);
    await booking.done;
    await reverseConsumption(ctx('anna'), booking.id, booking.data);
    const txs = await all<Transaction>('transactions');
    expect(txs.reduce((a, t) => a + t.amount, 0)).toBe(0);
    expect(txs).toHaveLength(2);
  });
  it('Helfer bucht für ein aktives, aber nicht für ein inaktives Mitglied', async () => {
    await bookConsumption(ctx('helga'), 'm-anna', PRODUCT, LOCATION, null).done;
    await assertFails(bookConsumption(ctx('helga'), 'm-alt', PRODUCT, LOCATION, null).done);
  });
  it('Helfertag: gratis während des Anlasses, nicht mehr danach', async () => {
    const running = helperDay('laeuft', -hour, hour), over = helperDay('vorbei', -3 * hour, -hour);
    await env.withSecurityRulesDisabled(async (c) => {
      for (const { id, ...h } of [running, over]) await setDoc(doc(c.firestore() as unknown as Firestore, `${C}/helperDays/${id}`), h);
    });
    const free = bookConsumption(ctx('anna'), 'm-anna', PRODUCT, LOCATION, running);
    await free.done;
    expect(free.data.amount).toBe(0);
    await assertFails(bookConsumption(ctx('anna'), 'm-anna', PRODUCT, LOCATION, over).done);
  });
});

describe('Kasse', () => {
  const payment = { memberId: 'm-anna', memberName: 'Anna', drinks: 2500, fee: 7500, date: '2026-12-20', note: 'Zahlung' };
  it('Barzahlung mit Beitrag bringt den ganzen Betrag in die Kasse', async () => {
    await recordPayment(ctx('kurt'), { ...payment, method: 'cash' });
    expect((await all<{ amount: number }>('cashBook')).reduce((a, c) => a + c.amount, 0)).toBe(10000);
    expect((await all<Transaction>('transactions'))[0]).toMatchObject({ amount: -2500, fee: 7500 });
  });
  it('TWINT-Zahlung berührt die Kasse nicht', async () => {
    await recordPayment(ctx('kurt'), { ...payment, fee: 0, method: 'twint' });
    expect(await all('cashBook')).toHaveLength(0);
  });
  it('Korrektur und Kassabuch', async () => {
    await recordAdjustment(ctx('kurt'), 'm-anna', 500, 'Nachtrag');
    await recordCash(ctx('kurt'), { date: '2026-12-20', note: 'Anfangsbestand', amount: 30000, type: 'opening' });
  });
  it('Revisor und Helfer können nicht buchen', async () => {
    await assertFails(recordPayment(ctx('rita'), { ...payment, method: 'cash' }));
    await assertFails(recordCash(ctx('helga'), { date: '2026-12-20', note: 'x', amount: 1, type: 'income' }));
  });
});

describe('Einkauf', () => {
  it('Entwurf speichern, verbuchen, nicht doppelt verbuchen', async () => {
    await savePurchaseDraft(ctx('kurt'), purchase());
    await postPurchase(ctx('kurt'), purchase());
    await assertFails(postPurchase(ctx('kurt'), purchase()));
    expect(await all('stockMovements')).toHaveLength(1);
    expect(await all('cashBook')).toHaveLength(1);
  });
  it('gleiches Produkt in zwei Positionen wird zusammengefasst', async () => {
    const item = purchase().items[0];
    await postPurchase(ctx('kurt'), purchase({ items: [item, { ...item, quantity: -4 }] }));
    expect((await all<StockMovement>('stockMovements')).map((m) => m.quantity)).toEqual([20]);
  });
  it('viele Produkte gehen, zu viele geben eine klare Meldung', async () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => ({ productId: `p${i}`, label: '', quantity: 1, amount: 100, storageLocationId: 'kuehl' }));
    await postPurchase(ctx('kurt'), purchase({ items: items(14), total: 1400 }));
    expect(() => postPurchase(ctx('kurt'), purchase({ id: 'einkauf2', items: items(15) }))).toThrow(ActionError);
  });
  it('Rückerstattung geht genau einmal', async () => {
    const p = purchase({ paymentMethod: 'private', paidBy: 'Ralph' });
    await postPurchase(ctx('kurt'), p);
    await reimbursePurchase(ctx('kurt'), p);
    await assertFails(reimbursePurchase(ctx('kurt'), p));
    expect(await all('cashBook')).toHaveLength(1);
  });
  it('Entwurf löschen geht, verbuchter Einkauf bleibt', async () => {
    await savePurchaseDraft(ctx('kurt'), purchase());
    await deletePurchaseDraft(ctx('kurt'), 'einkauf1');
    await postPurchase(ctx('kurt'), purchase());
    await assertFails(deletePurchaseDraft(ctx('kurt'), 'einkauf1'));
  });
});

describe('Depot beim Händler', () => {
  const beer: Product = { ...PRODUCT, bottleDeposit: 30, crateSize: 24, crateDeposit: 500 };
  it('rechnet Flaschen und ganze Gebinde', () => {
    expect(depositFor(beer, 50)).toEqual({ productId: 'p0', bottles: 50, crates: 2, amount: 2500 });
    expect(depositFor(beer, -24)).toMatchObject({ bottles: -24, crates: -1, amount: -1220 });
    expect(depositFor(PRODUCT, 24)).toBeNull();
  });
  it('Einkauf und Rückgabe führen den Depotstand, Depot ist kein Aufwand', async () => {
    const line = depositFor(beer, 48)!;
    const p = purchase({ deposits: [line], returns: [{ productId: 'p0', bottles: -24, crates: -1, amount: -1220 }], depositTotal: 1220, total: 4080 + 1220 });
    await postPurchase(ctx('kurt'), p);
    await assertFails(postPurchase(ctx('kurt'), p));
    const movements = await all<DepositMovement>('depositMovements');
    expect(depositBalances(movements).get('p0')).toEqual({ bottles: 24, crates: 1, amount: 1220 });
    expect(purchaseCost(p)).toBe(4080);
  });
  it('Einkauf ohne Depot', async () => {
    await postPurchase(ctx('kurt'), purchase({ deposits: [], returns: [], depositTotal: 0 }));
    expect(await all('depositMovements')).toHaveLength(0);
  });
  it('nur der Kassier passt Leergut an', async () => {
    const line = { productId: 'p0', bottles: 10, crates: 0, amount: 300 };
    await adjustDeposit(ctx('kurt'), line, 'gezählt');
    await assertFails(adjustDeposit(ctx('anna'), line, 'gezählt'));
    await assertFails(getDocs(collection(ctx('anna').db, `${C}/depositMovements`)));
  });
});

describe('Inventar', () => {
  it('Korrektur, Umlagerung und Inventur über alle 40 Produkte', async () => {
    await adjustStock(ctx('kurt'), 'p0', 'kuehl', 24, 'Anfangsbestand');
    await transferStock(ctx('kurt'), 'p0', 10, { id: 'kuehl', name: 'Kühlschrank' }, { id: 'keller', name: 'Keller' });
    await recordStocktake(ctx('kurt'), 'kuehl', Array.from({ length: 40 }, (_, i) => ({ productId: `p${i}`, quantity: i === 1 ? 0 : 2 })));
    const levels = stock(await all<StockMovement>('stockMovements'), []);
    expect([qty(levels, 'p0', 'kuehl'), qty(levels, 'p0', 'keller'), qty(levels, 'p1', 'kuehl'), qty(levels, 'p39', 'kuehl')]).toEqual([16, 10, 0, 2]);
  });
});

describe('Mitglieder und Import', () => {
  const entries = (n: number): ImportEntry[] => Array.from({ length: n }, (_, i) => ({ lastName: `Müller ${i}`, firstName: 'Zoë', email: `m${i}@example.ch`, balance: 100 + i }));
  it('50 Mitglieder mit Zugang und Saldo importieren', async () => {
    await importBalances(ctx('kurt'), entries(50), '2026-12-31', 'MFGO', 5);
    expect(await all('members')).toHaveLength(55);
    expect(await all('access')).toHaveLength(54);
    expect((await all<Transaction>('transactions')).reduce((a, t) => a + t.amount, 0)).toBe(50 * 100 + 1225);
  });
  it('Übertrag zum selben Stichtag lässt sich nicht doppelt buchen', async () => {
    const existing = { id: 'm-anna', lastName: 'anna', firstName: '', email: 'anna@example.ch', active: true, role: 'member' } as Member;
    const entry = { lastName: 'anna', firstName: '', email: '', balance: 500, existing };
    await importBalances(ctx('kurt'), [entry], '2026-12-31', 'MFGO', 5);
    await assertFails(importBalances(ctx('kurt'), [entry], '2026-12-31', 'MFGO', 5));
    expect((await all<Transaction>('transactions')).map((t) => t.id)).toEqual([carryoverId('2026-12-31', 'm-anna')]);
  });
  it('E-Mail ändern verschiebt den Zugang, Deaktivieren entzieht ihn', async () => {
    const member = { lastName: 'Anna', firstName: '', email: 'neu@example.ch', phone: '', role: 'member' as const, active: true, reference: '', feeExempt: false };
    await saveMember(ctx('kurt'), member, 'm-anna', 'anna@example.ch');
    expect((await all<{ id: string }>('access')).map((a) => a.id)).not.toContain('anna@example.ch');
    await saveMember(ctx('kurt'), { ...member, active: false }, 'm-anna', 'neu@example.ch');
    expect((await all<{ id: string }>('access')).map((a) => a.id)).not.toContain('neu@example.ch');
  });
});

describe('Verein und Uploads', () => {
  const club = { id: 'neu', name: 'Neuer Verein', shortName: 'NEU', color: '#1D4F86', lastName: 'Muster', firstName: 'Max', email: 'max@example.ch', storage: 'Lager', pickup: 'Theke' };
  it('Betreiber legt einen Verein an, ein zweites Anlegen überschreibt ihn nicht', async () => {
    await createClub(operator(), club);
    await assertFails(createClub(operator(), { ...club, name: 'Überschrieben' }));
    expect((await getDoc(doc(operator(), 'clubs/neu'))).data()?.name).toBe('Neuer Verein');
  });
  it('Kassier kann keinen Verein anlegen', async () => {
    await assertFails(createClub(ctx('kurt').db, club));
  });
  it('Upload anmelden: Kassier und Betreiber ja, Mitglied nein', async () => {
    await announceUpload(ctx('kurt'), 'receipt', 1000, 'image/jpeg');
    await announceUpload({ db: operator(), base: C, uid: 'u-op' }, 'logo', 1000, 'image/png');
    await assertFails(announceUpload(ctx('anna'), 'receipt', 1000, 'image/jpeg'));
  });
});

describe('Datenschutz', () => {
  it('Helfer sieht nur Namen, keine Kontaktdaten', async () => {
    await syncDirectory(ctx('kurt'), await all<Member>('members'), []);
    const entries = (await getDocs(collection(ctx('helga').db, `${C}/directory`))).docs.map((d) => d.data());
    expect(entries).toHaveLength(5);
    expect(Object.keys(entries[0]).sort()).toEqual(['active', 'firstName', 'lastName']);
    await assertFails(getDocs(collection(ctx('helga').db, `${C}/members`)));
    await assertFails(getDocs(collection(ctx('anna').db, `${C}/directory`)));
  });
  it('Verzeichnis folgt Import und Änderungen', async () => {
    await importBalances(ctx('kurt'), [{ lastName: 'Neu', firstName: 'Nina', email: '', balance: 0 }], '2026-12-31', 'MFGO', 5);
    expect((await all<DirectoryEntry>('directory')).map((d) => d.lastName)).toEqual(['Neu']);
  });
  it('Mitglied löscht den eigenen Zugang samt Kontaktdaten, die Buchungen bleiben', async () => {
    await bookConsumption(ctx('anna'), 'm-anna', PRODUCT, LOCATION, null).done;
    await removeOwnAccess(ctx('anna').db, 'anna@example.ch', [{ clubId: 'mfgo', memberId: 'm-anna' }]);
    const member = (await all<Member>('members')).find((m) => m.id === 'm-anna')!;
    expect([member.lastName, member.email]).toEqual(['anna', '']);
    expect(await all('transactions')).toHaveLength(1);
    await assertFails(bookConsumption(ctx('anna'), 'm-anna', PRODUCT, LOCATION, null).done);
  });
  it('Fremden Zugang löschen oder den eigenen Namen ändern geht nicht', async () => {
    await assertFails(removeOwnAccess(ctx('anna').db, 'helga@example.ch', [{ clubId: 'mfgo', memberId: 'm-helga' }]));
    await assertFails(updateDoc(doc(ctx('anna').db, `${C}/members/m-anna`), { lastName: 'x', email: '', phone: '' }));
    await assertFails(updateDoc(doc(ctx('anna').db, `${C}/members/m-anna`), { email: 'fremd@example.ch' }));
  });
  it('Wer ein Amt hat, kann den eigenen Zugang nicht löschen', async () => {
    await assertFails(deleteDoc(doc(ctx('rita').db, `${C}/access/rita@example.ch`)));
    await assertFails(removeOwnAccess(ctx('rita').db, 'rita@example.ch', [{ clubId: 'mfgo', memberId: 'm-rita' }]));
  });
});
