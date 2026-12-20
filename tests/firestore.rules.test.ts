/**
 * Tests der Firestore-Sicherheitsregeln. Laufen gegen den lokalen Emulator:
 *   npm run test:rules
 * Jeder Angriff (negative Menge, falscher Preis, fremdes Konto, Rollenwechsel …) muss scheitern.
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, serverTimestamp, setDoc, Timestamp, updateDoc, deleteDoc } from 'firebase/firestore';

let env: RulesTestEnvironment;
const V = 'vereine/mfgo';

const nutzer = {
  anna: { uid: 'u-anna', email: 'anna@example.ch', mid: 'm-anna', rolle: 'mitglied' },
  beat: { uid: 'u-beat', email: 'beat@example.ch', mid: 'm-beat', rolle: 'mitglied' },
  helga: { uid: 'u-helga', email: 'helga@example.ch', mid: 'm-helga', rolle: 'helfer' },
  kurt: { uid: 'u-kurt', email: 'kurt@example.ch', mid: 'm-kurt', rolle: 'kassier' },
  rita: { uid: 'u-rita', email: 'rita@example.ch', mid: 'm-rita', rolle: 'revisor' }
} as const;
type Name = keyof typeof nutzer;

const db = (n: Name, verified = true) =>
  env.authenticatedContext(nutzer[n].uid, { email: nutzer[n].email, email_verified: verified }).firestore();

function konsum(n: Name, extra: Record<string, unknown> = {}) {
  return {
    typ: 'konsum', mitgliedId: nutzer[n].mid, produktId: 'bier', produktName: 'Quöllfrisch',
    menge: 1, preis: 250, betrag: 250, bezugsortId: 'platz', lagerortId: 'kuehl', helfertagId: null,
    zeit: serverTimestamp(), clientZeit: Timestamp.now(), erfasstVon: nutzer[n].uid, ...extra
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-refill',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 }
  });
});
afterAll(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const f = ctx.firestore();
    await setDoc(doc(f, V), { name: 'Modellfluggruppe Oberriet', kurz: 'MFGO', farbe: '#E30613' });
    await setDoc(doc(f, 'vereine/andere'), { name: 'Anderer Verein', kurz: 'AV', farbe: '#1D4F86' });
    for (const n of Object.values(nutzer)) {
      await setDoc(doc(f, `${V}/mitglieder/${n.mid}`), { name: n.mid, vorname: '', email: n.email, telefon: '', rolle: n.rolle, aktiv: true, referenz: '', beitragsbefreit: false });
      await setDoc(doc(f, `${V}/zugang/${n.email}`), { email: n.email, mitgliedId: n.mid, rolle: n.rolle });
    }
    await setDoc(doc(f, `${V}/produkte/bier`), { name: 'Quöllfrisch', preis: 250, aktiv: true, kategorie: 'Bier/Saft' });
    await setDoc(doc(f, `${V}/produkte/alt`), { name: 'Altes Produkt', preis: 100, aktiv: false, kategorie: 'Mineral' });
    await setDoc(doc(f, `${V}/lagerorte/kuehl`), { name: 'Kühlschrank', aktiv: true });
    await setDoc(doc(f, `${V}/bezugsorte/platz`), { name: 'Platz', aktiv: true, lagerortId: 'kuehl' });
    const jetzt = Date.now();
    await setDoc(doc(f, `${V}/helfertage/heute`), { anlass: 'Platzpflege', von: Timestamp.fromMillis(jetzt - 3600e3), bis: Timestamp.fromMillis(jetzt + 3600e3) });
    await setDoc(doc(f, `${V}/helfertage/vorbei`), { anlass: 'Alt', von: Timestamp.fromMillis(jetzt - 10 * 86400e3), bis: Timestamp.fromMillis(jetzt - 9 * 86400e3) });
    await setDoc(doc(f, `${V}/buchungen/b-beat`), { ...konsum('beat'), zeit: Timestamp.now() });
  });
});

describe('Konsum erfassen', () => {
  it('Mitglied bucht ein Bier für sich', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna')));
  });
  it('mehrere Stück in einer Buchung', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { menge: 3, betrag: 750 })));
  });
  it('negative Menge wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { menge: -2, betrag: -500 })));
  });
  it('Menge 0 wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { menge: 0, betrag: 0 })));
  });
  it('Kommazahl als Menge wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { menge: 0.5, betrag: 125 })));
  });
  it('falscher Preis wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { preis: 10, betrag: 10 })));
  });
  it('Betrag passt nicht zu Preis × Menge', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { betrag: 0 })));
  });
  it('inaktives Produkt wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { produktId: 'alt', produktName: 'Altes Produkt', preis: 100, betrag: 100 })));
  });
  it('falscher Lagerort zum Bezugsort wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { lagerortId: 'anderswo' })));
  });
  it('Buchung auf ein fremdes Konto wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { mitgliedId: nutzer.beat.mid })));
  });
  it('Helfer darf für andere buchen', async () => {
    await assertSucceeds(setDoc(doc(db('helga'), `${V}/buchungen/x1`), konsum('helga', { mitgliedId: nutzer.anna.mid })));
  });
  it('erfundene Zeit wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { zeit: Timestamp.fromMillis(Date.now() - 86400e3 * 30) })));
  });
  it('unbekannte Felder werden abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { rabatt: 100 })));
  });
  it('ohne bestätigte E-Mail kein Zugriff', async () => {
    await assertFails(setDoc(doc(db('anna', false), `${V}/buchungen/x1`), konsum('anna')));
  });
  it('fremder Verein ist gesperrt', async () => {
    await assertFails(getDoc(doc(db('anna'), 'vereine/andere')));
    await assertFails(setDoc(doc(db('anna'), 'vereine/andere/buchungen/x1'), konsum('anna')));
  });
});

describe('Helfertag', () => {
  it('Betrag 0 während des Helfertags', async () => {
    await assertSucceeds(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { helfertagId: 'heute', betrag: 0 })));
  });
  it('Betrag 0 an einem vergangenen Helfertag wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { helfertagId: 'vorbei', betrag: 0 })));
  });
  it('Betrag 0 ohne Helfertag wird abgelehnt', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/x1`), konsum('anna', { betrag: 0 })));
  });
});

describe('Buchungen sind unveränderlich', () => {
  it('ändern verboten, auch für den Kassier', async () => {
    await assertFails(updateDoc(doc(db('beat'), `${V}/buchungen/b-beat`), { menge: 0 }));
    await assertFails(updateDoc(doc(db('kurt'), `${V}/buchungen/b-beat`), { betrag: 0 }));
  });
  it('löschen verboten', async () => {
    await assertFails(deleteDoc(doc(db('beat'), `${V}/buchungen/b-beat`)));
    await assertFails(deleteDoc(doc(db('kurt'), `${V}/buchungen/b-beat`)));
  });
});

describe('Storno', () => {
  const storno = (extra: Record<string, unknown> = {}) => ({
    typ: 'storno', bezug: 'b-beat', mitgliedId: nutzer.beat.mid, produktId: 'bier', produktName: 'Quöllfrisch',
    menge: -1, preis: 250, betrag: -250, bezugsortId: 'platz', lagerortId: 'kuehl', helfertagId: null,
    zeit: serverTimestamp(), clientZeit: Timestamp.now(), erfasstVon: nutzer.beat.uid, ...extra
  });
  it('eigene Buchung innert Frist stornieren', async () => {
    await assertSucceeds(setDoc(doc(db('beat'), `${V}/buchungen/storno_b-beat`), storno()));
  });
  it('zweites Storno derselben Buchung scheitert', async () => {
    await assertSucceeds(setDoc(doc(db('beat'), `${V}/buchungen/storno_b-beat`), storno()));
    await assertFails(setDoc(doc(db('beat'), `${V}/buchungen/storno_b-beat`), storno()));
  });
  it('Storno mit höherem Betrag als die Buchung scheitert', async () => {
    await assertFails(setDoc(doc(db('beat'), `${V}/buchungen/storno_b-beat`), storno({ betrag: -2500, menge: -10 })));
  });
  it('Storno unter anderer ID scheitert', async () => {
    await assertFails(setDoc(doc(db('beat'), `${V}/buchungen/irgendwas`), storno()));
  });
  it('fremde Buchung stornieren scheitert', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/storno_b-beat`), storno({ erfasstVon: nutzer.anna.uid })));
  });
  it('Storno nach Ablauf der Frist scheitert', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${V}/buchungen/b-alt`), { ...konsum('beat'), zeit: Timestamp.fromMillis(Date.now() - 3600e3) });
    });
    await assertFails(setDoc(doc(db('beat'), `${V}/buchungen/storno_b-alt`), storno({ bezug: 'b-alt' })));
  });
});

describe('Zahlungen und Rollen', () => {
  const zahlung = (n: Name, extra: Record<string, unknown> = {}) => ({
    typ: 'zahlung', mitgliedId: nutzer.anna.mid, betrag: -5000, art: 'twint', text: 'Zahlung TWINT', datum: '2027-04-17',
    zeit: serverTimestamp(), erfasstVon: nutzer[n].uid, ...extra
  });
  it('Kassier erfasst eine Zahlung', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${V}/buchungen/z1`), zahlung('kurt')));
  });
  it('Mitglied kann sich keine Zahlung gutschreiben', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/buchungen/z1`), zahlung('anna')));
  });
  it('Helfer kann keine Zahlung erfassen', async () => {
    await assertFails(setDoc(doc(db('helga'), `${V}/buchungen/z1`), zahlung('helga')));
  });
  it('Revisor kann nichts schreiben', async () => {
    await assertFails(setDoc(doc(db('rita'), `${V}/buchungen/z1`), zahlung('rita')));
    await assertFails(setDoc(doc(db('rita'), `${V}/produkte/bier`), { name: 'Quöllfrisch', preis: 1, aktiv: true }));
  });
  it('Mitglied macht sich nicht selbst zum Kassier', async () => {
    await assertFails(setDoc(doc(db('anna'), `${V}/zugang/${nutzer.anna.email}`), { email: nutzer.anna.email, mitgliedId: nutzer.anna.mid, rolle: 'kassier' }));
    await assertFails(updateDoc(doc(db('anna'), `${V}/mitglieder/${nutzer.anna.mid}`), { rolle: 'kassier' }));
  });
  it('Mitglied ändert keinen Preis', async () => {
    await assertFails(updateDoc(doc(db('anna'), `${V}/produkte/bier`), { preis: 0 }));
  });
  it('Kassier ändert Preis', async () => {
    await assertSucceeds(setDoc(doc(db('kurt'), `${V}/produkte/bier`), { name: 'Quöllfrisch', preis: 280, aktiv: true, kategorie: 'Bier/Saft' }));
  });
});

describe('Lesen', () => {
  it('Mitglied sieht eigene Buchungen', async () => {
    await assertSucceeds(getDocs(query(collection(db('beat'), `${V}/buchungen`), where('mitgliedId', '==', nutzer.beat.mid))));
  });
  it('Mitglied sieht keine fremden Buchungen', async () => {
    await assertFails(getDocs(query(collection(db('anna'), `${V}/buchungen`), where('mitgliedId', '==', nutzer.beat.mid))));
    await assertFails(getDocs(collection(db('anna'), `${V}/buchungen`)));
  });
  it('Revisor sieht alles', async () => {
    await assertSucceeds(getDocs(collection(db('rita'), `${V}/buchungen`)));
  });
  it('Mitglied sieht nur das eigene Mitgliederdokument', async () => {
    await assertSucceeds(getDoc(doc(db('anna'), `${V}/mitglieder/${nutzer.anna.mid}`)));
    await assertFails(getDoc(doc(db('anna'), `${V}/mitglieder/${nutzer.beat.mid}`)));
  });
  it('Kassenbuch nur für Kassier und Revisor', async () => {
    await assertFails(getDocs(collection(db('anna'), `${V}/kassabuch`)));
    await assertSucceeds(getDocs(collection(db('kurt'), `${V}/kassabuch`)));
  });
});
