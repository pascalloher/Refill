// Tests der Firestore- und Storage-Regeln gegen den Emulator: npm run test:rules
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, serverTimestamp, setDoc, Timestamp, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';

let env: RulesTestEnvironment;
const C = 'clubs/mfgo';

const users = {
  anna: { uid: 'u-anna', email: 'anna@example.ch', memberId: 'm-anna', role: 'member' },
  beat: { uid: 'u-beat', email: 'beat@example.ch', memberId: 'm-beat', role: 'member' },
  helga: { uid: 'u-helga', email: 'helga@example.ch', memberId: 'm-helga', role: 'helper' },
  kurt: { uid: 'u-kurt', email: 'kurt@example.ch', memberId: 'm-kurt', role: 'treasurer' },
  rita: { uid: 'u-rita', email: 'rita@example.ch', memberId: 'm-rita', role: 'auditor' }
} as const;
type User = keyof typeof users;

const db = (n: User, verified = true) =>
  env.authenticatedContext(users[n].uid, { email: users[n].email, email_verified: verified }).firestore();

function consumption(n: User, extra: Record<string, unknown> = {}) {
  return {
    type: 'consumption', memberId: users[n].memberId, productId: 'bier', productName: 'Quöllfrisch',
    quantity: 1, price: 250, amount: 250, pickupLocationId: 'platz', storageLocationId: 'kuehl', helperDayId: null,
    createdAt: serverTimestamp(), clientTime: Timestamp.now(), createdBy: users[n].uid, ...extra
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-refill',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 }
  });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, C), { name: 'Modellfluggruppe Oberriet', shortName: 'MFGO', color: '#E30613' });
    await setDoc(doc(f, 'clubs/andere'), { name: 'Anderer Verein', shortName: 'AV', color: '#1D4F86' });
    for (const n of Object.values(users)) {
      await setDoc(doc(f, `${C}/members/${n.memberId}`), { lastName: n.memberId, firstName: '', email: n.email, phone: '', role: n.role, active: true, reference: '', feeExempt: false });
      await setDoc(doc(f, `${C}/access/${n.email}`), { email: n.email, memberId: n.memberId, role: n.role });
    }
    await setDoc(doc(f, `${C}/products/bier`), { name: 'Quöllfrisch', price: 250, active: true, category: 'Bier/Saft' });
    await setDoc(doc(f, `${C}/products/alt`), { name: 'Altes Produkt', price: 100, active: false, category: 'Mineral' });
    await setDoc(doc(f, `${C}/storageLocations/kuehl`), { name: 'Kühlschrank', active: true });
    await setDoc(doc(f, `${C}/pickupLocations/platz`), { name: 'Platz', active: true, storageLocationId: 'kuehl' });
    const now = Date.now();
    await setDoc(doc(f, `${C}/helperDays/heute`), { occasion: 'Platzpflege', start: Timestamp.fromMillis(now - 3600e3), end: Timestamp.fromMillis(now + 3600e3) });
    await setDoc(doc(f, `${C}/helperDays/vorbei`), { occasion: 'Alt', start: Timestamp.fromMillis(now - 10 * 86400e3), end: Timestamp.fromMillis(now - 9 * 86400e3) });
    await setDoc(doc(f, `${C}/transactions/b-beat`), { ...consumption('beat'), createdAt: Timestamp.now() });
  });
});

describe('Konsum erfassen', () => {
  it('Mitglied bucht ein Bier für sich', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna')));
  });
  it('mehrere Stück in einer Buchung', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { quantity: 3, amount: 750 })));
  });
  it('negative Menge wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { quantity: -2, amount: -500 })));
  });
  it('Menge 0 wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { quantity: 0, amount: 0 })));
  });
  it('Kommazahl als Menge wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { quantity: 0.5, amount: 125 })));
  });
  it('falscher Preis wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { price: 10, amount: 10 })));
  });
  it('Betrag passt nicht zu Preis × Menge', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { amount: 0 })));
  });
  it('inaktives Produkt wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { productId: 'alt', productName: 'Altes Produkt', price: 100, amount: 100 })));
  });
  it('falscher Lagerort zum Bezugsort wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { storageLocationId: 'anderswo' })));
  });
  it('Buchung auf ein fremdes Konto wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { memberId: users.beat.memberId })));
  });
  it('Helfer darf für andere buchen', async () => {
    await assertSucceeds(setDoc(doc(db('helga'), `${C}/transactions/x1`), consumption('helga', { memberId: users.anna.memberId })));
  });
  it('erfundene Zeit wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { createdAt: Timestamp.fromMillis(Date.now() - 86400e3 * 30) })));
  });
  it('unbekannte Felder werden abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { discount: 100 })));
  });
  it('ohne bestätigte E-Mail kein Zugriff', async () => {
    await assertFails(setDoc(doc(db('anna', false), `${C}/transactions/x1`), consumption('anna')));
  });
  it('fremder Verein ist gesperrt', async () => {
    await assertFails(getDoc(doc(db('anna'), 'clubs/andere')));
    await assertFails(setDoc(doc(db('anna'), 'clubs/andere/transactions/x1'), consumption('anna')));
  });
});

describe('Helfertag', () => {
  it('Betrag 0 während des Helfertags', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { helperDayId: 'heute', amount: 0 })));
  });
  it('Betrag 0 an einem vergangenen Helfertag wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { helperDayId: 'vorbei', amount: 0 })));
  });
  it('Betrag 0 ohne Helfertag wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/x1`), consumption('anna', { amount: 0 })));
  });
});

describe('Buchungen sind unveränderlich', () => {
  it('ändern verboten, auch für den Kassier', async () => {
    await assertFails(updateDoc(doc(db('beat'), `${C}/transactions/b-beat`), { quantity: 0 }));
    await assertFails(updateDoc(doc(db('kurt'), `${C}/transactions/b-beat`), { amount: 0 }));
  });
  it('löschen verboten', async () => {
    await assertFails(deleteDoc(doc(db('beat'), `${C}/transactions/b-beat`)));
    await assertFails(deleteDoc(doc(db('kurt'), `${C}/transactions/b-beat`)));
  });
});

describe('Storno', () => {
  const reversal = (extra: Record<string, unknown> = {}) => ({
    type: 'reversal', reversalOf: 'b-beat', memberId: users.beat.memberId, productId: 'bier', productName: 'Quöllfrisch',
    quantity: -1, price: 250, amount: -250, pickupLocationId: 'platz', storageLocationId: 'kuehl', helperDayId: null,
    createdAt: serverTimestamp(), clientTime: Timestamp.now(), createdBy: users.beat.uid, ...extra
  });
  it('eigene Buchung innert Frist stornieren', async () => {
    await assertSucceeds(setDoc(doc(db('beat'), `${C}/transactions/reversal_b-beat`), reversal()));
  });
  it('zweites Storno derselben Buchung scheitert', async () => {
    await assertSucceeds(setDoc(doc(db('beat'), `${C}/transactions/reversal_b-beat`), reversal()));
    await assertFails(setDoc(doc(db('beat'), `${C}/transactions/reversal_b-beat`), reversal()));
  });
  it('Storno mit höherem Betrag als die Buchung scheitert', async () => {
    await assertFails(setDoc(doc(db('beat'), `${C}/transactions/reversal_b-beat`), reversal({ amount: -2500, quantity: -10 })));
  });
  it('Storno unter anderer ID scheitert', async () => {
    await assertFails(setDoc(doc(db('beat'), `${C}/transactions/irgendwas`), reversal()));
  });
  it('fremde Buchung stornieren scheitert', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/reversal_b-beat`), reversal({ createdBy: users.anna.uid })));
  });
  it('Storno nach Ablauf der Frist scheitert', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${C}/transactions/b-alt`), { ...consumption('beat'), createdAt: Timestamp.fromMillis(Date.now() - 3600e3) });
    });
    await assertFails(setDoc(doc(db('beat'), `${C}/transactions/reversal_b-alt`), reversal({ reversalOf: 'b-alt' })));
  });
});

describe('Zahlungen und Rollen', () => {
  const payment = (n: User, extra: Record<string, unknown> = {}) => ({
    type: 'payment', memberId: users.anna.memberId, amount: -5000, method: 'twint', note: 'Zahlung TWINT', date: '2027-04-17',
    createdAt: serverTimestamp(), createdBy: users[n].uid, ...extra
  });
  it('Kassier erfasst eine Zahlung', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/transactions/z1`), payment('kurt')));
  });
  it('Mitglied kann sich keine Zahlung gutschreiben', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/transactions/z1`), payment('anna')));
  });
  it('Helfer kann keine Zahlung erfassen', async () => {
    await assertFails(setDoc(doc(db('helga'), `${C}/transactions/z1`), payment('helga')));
  });
  it('Revisor kann nichts schreiben', async () => {
    await assertFails(setDoc(doc(db('rita'), `${C}/transactions/z1`), payment('rita')));
    await assertFails(setDoc(doc(db('rita'), `${C}/products/bier`), { name: 'Quöllfrisch', price: 1, active: true }));
  });
  it('Mitglied macht sich nicht selbst zum Kassier', async () => {
    await assertFails(setDoc(doc(db('anna'), `${C}/access/${users.anna.email}`), { email: users.anna.email, memberId: users.anna.memberId, role: 'treasurer' }));
    await assertFails(updateDoc(doc(db('anna'), `${C}/members/${users.anna.memberId}`), { role: 'treasurer' }));
  });
  it('Mitglied ändert keinen Preis', async () => {
    await assertFails(updateDoc(doc(db('anna'), `${C}/products/bier`), { price: 0 }));
  });
  it('Kassier ändert Preis', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/products/bier`), { name: 'Quöllfrisch', price: 280, active: true, category: 'Bier/Saft' }));
  });
});

describe('Lesen', () => {
  it('Mitglied sieht eigene Buchungen', async () => {
    await assertSucceeds(getDocs(query(collection(db('beat'), `${C}/transactions`), where('memberId', '==', users.beat.memberId))));
  });
  it('Mitglied sieht keine fremden Buchungen', async () => {
    await assertFails(getDocs(query(collection(db('anna'), `${C}/transactions`), where('memberId', '==', users.beat.memberId))));
    await assertFails(getDocs(collection(db('anna'), `${C}/transactions`)));
  });
  it('Revisor sieht alles', async () => {
    await assertSucceeds(getDocs(collection(db('rita'), `${C}/transactions`)));
  });
  it('Mitglied sieht nur das eigene Mitgliederdokument', async () => {
    await assertSucceeds(getDoc(doc(db('anna'), `${C}/members/${users.anna.memberId}`)));
    await assertFails(getDoc(doc(db('anna'), `${C}/members/${users.beat.memberId}`)));
  });
  it('Kassenbuch nur für Kassier und Revisor', async () => {
    await assertFails(getDocs(collection(db('anna'), `${C}/cashBook`)));
    await assertSucceeds(getDocs(collection(db('kurt'), `${C}/cashBook`)));
  });
});

describe('UTF-8', () => {
  const member = (lastName: string, firstName: string) => ({
    lastName, firstName, email: 'zoe@example.ch', phone: '+41 71 000 00 00', role: 'member', active: true, reference: 'MFGO-099', feeExempt: false
  });
  it('Namen mit Umlauten, Akzenten und anderen Schriften', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/members/neu`), member('Müller-Šimić', 'Zoë Françoise')));
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/members/neu2`), member('Παπαδόπουλος', 'Łukasz 李')));
  });
  it('Produktname mit Emoji', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/products/neu`), { name: 'Rivella 🍺 Grün', price: 300, active: true, category: 'Mineral' }));
  });
  it('Längenbegrenzung zählt Zeichen, nicht Bytes', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${C}/members/lang`), member('ü'.repeat(80), 'ä')));
    await assertFails(setDoc(doc(db('kurt'), `${C}/members/zulang`), member('ü'.repeat(81), 'ä')));
  });
});

describe('Uploads und Tageskontingent', () => {
  const MB = 1024 * 1024;
  const ID = 'abcdefghij0123456789';
  const today = () => String(Math.floor(Date.now() / 86400000));
  const upload = (n: User, size: number, extra: Record<string, unknown> = {}) => ({
    kind: 'receipt', size, contentType: 'image/jpeg', day: today(), createdAt: serverTimestamp(), createdBy: users[n].uid, ...extra
  });
  function announce(n: User, size: number, opts: { before?: { bytes: number; count: number }; id?: string; extra?: Record<string, unknown>; quota?: Record<string, unknown> } = {}) {
    const f = db(n);
    const id = opts.id ?? ID;
    const before = opts.before ?? { bytes: 0, count: 0 };
    const batch = writeBatch(f);
    batch.set(doc(f, `${C}/uploadQuota/${today()}`), { bytes: before.bytes + size, count: before.count + 1, lastUploadId: id, ...opts.quota });
    batch.set(doc(f, `${C}/uploads/${id}`), upload(n, size, opts.extra));
    return batch.commit();
  }
  const seedQuota = (bytes: number, count: number) => env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), `${C}/uploadQuota/${today()}`), { bytes, count, lastUploadId: 'zzzzzzzzzzzzzzzzzzzz' }));
  const seedUpload = (size: number, kind = 'receipt', n: User = 'kurt', id = ID) => env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), `${C}/uploads/${id}`), { ...upload(n, size, { kind }), createdAt: Timestamp.now() }));
  const put = (n: User, path: string, size: number, contentType = 'image/jpeg') =>
    env.authenticatedContext(users[n].uid, { email: users[n].email, email_verified: true })
      .storage().ref(path).put(new Uint8Array(size), { contentType }).then((s) => s);

  it('Kassier meldet einen Beleg an', async () => {
    await assertSucceeds(announce('kurt', 2 * MB));
  });
  it('Mitglied kann keine Datei anmelden', async () => {
    await assertFails(announce('anna', 1000));
  });
  it('Anmeldung ohne Kontingent scheitert', async () => {
    await assertFails(setDoc(doc(db('kurt'), `${C}/uploads/${ID}`), upload('kurt', 1000)));
  });
  it('Kontingent mit falscher Grösse scheitert', async () => {
    await assertFails(announce('kurt', 1000, { quota: { bytes: 10 } }));
  });
  it('Beleg über 10 MB scheitert', async () => {
    await assertFails(announce('kurt', 10 * MB + 1));
  });
  it('Logo über 2 MB scheitert', async () => {
    await assertFails(announce('kurt', 2 * MB + 1, { extra: { kind: 'logo', contentType: 'image/png' } }));
  });
  it('SVG wird abgelehnt', async () => {
    await assertFails(announce('kurt', 1000, { extra: { kind: 'logo', contentType: 'image/svg+xml' } }));
  });
  it('Tageslimit 50 MB', async () => {
    await seedQuota(49 * MB, 5);
    await assertSucceeds(announce('kurt', MB, { before: { bytes: 49 * MB, count: 5 } }));
    await assertFails(announce('kurt', 1, { before: { bytes: 50 * MB, count: 6 }, id: 'bbbbbbbbbbbbbbbbbbbb' }));
  });
  it('Tageslimit 30 Dateien', async () => {
    await seedQuota(1000, 30);
    await assertFails(announce('kurt', 1000, { before: { bytes: 1000, count: 30 } }));
  });
  it('anderer Tag wird abgelehnt', async () => {
    await assertFails(announce('kurt', 1000, { extra: { day: '1' } }));
  });
  it('Kontingent lässt sich nicht zurücksetzen', async () => {
    await seedQuota(40 * MB, 20);
    await assertFails(setDoc(doc(db('kurt'), `${C}/uploadQuota/${today()}`), { bytes: 0, count: 0, lastUploadId: 'cccccccccccccccccccc' }));
  });
  it('angemeldeten Beleg hochladen', async () => {
    await seedUpload(1000);
    await assertSucceeds(put('kurt', `${C}/receipts/${ID}`, 1000));
  });
  it('nicht angemeldete Datei scheitert', async () => {
    await assertFails(put('kurt', `${C}/receipts/${ID}`, 1000));
  });
  it('andere Grösse als angemeldet scheitert', async () => {
    await seedUpload(1000);
    await assertFails(put('kurt', `${C}/receipts/${ID}`, 5000));
  });
  it('anderer Typ als angemeldet scheitert', async () => {
    await seedUpload(1000);
    await assertFails(put('kurt', `${C}/receipts/${ID}`, 1000, 'text/html'));
  });
  it('Beleg überschreiben scheitert', async () => {
    const id = 'overwrite0123456789a';
    await seedUpload(1000, 'receipt', 'kurt', id);
    await assertSucceeds(put('kurt', `${C}/receipts/${id}`, 1000));
    await assertFails(put('kurt', `${C}/receipts/${id}`, 1000));
  });
  it('fremde Anmeldung kann niemand verwenden', async () => {
    await seedUpload(1000);
    await assertFails(put('anna', `${C}/receipts/${ID}`, 1000));
  });
  it('abgelaufene Anmeldung scheitert', async () => {
    const id = 'expired0123456789abc';
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), `${C}/uploads/${id}`), { ...upload('kurt', 1000), createdAt: Timestamp.fromMillis(Date.now() - 2 * 3600e3) }));
    await assertFails(put('kurt', `${C}/receipts/${id}`, 1000));
  });
});
