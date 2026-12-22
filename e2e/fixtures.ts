import { test as base, expect, type Page } from '@playwright/test';

const FIRESTORE = 'http://127.0.0.1:8080';
const AUTH = 'http://127.0.0.1:9099';
const PROJECT = 'demo-refill';
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
export const PASSWORD = 'nur-fuer-den-emulator';

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: OWNER, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
  return res.json();
}

function encode(v: unknown): object {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: fields(v as Record<string, unknown>) } };
}
const fields = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, encode(v)]));

const documents = `${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents`;
export const put = (path: string, data: Record<string, unknown>) => call(`${documents}/${path}`, 'PATCH', { fields: fields(data) });
export async function count(path: string): Promise<number> {
  return ((await call(`${documents}/${path}?pageSize=300`, 'GET')).documents ?? []).length;
}

const PEOPLE = [
  ['anna', 'Müller', 'Anna', 'member'], ['helga', 'Šimić', 'Helga', 'helper'], ['kurt', 'Kassier', 'Kurt', 'treasurer']
] as const;

async function seed() {
  await call(`${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, 'DELETE');
  await call(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, 'DELETE');
  const c = 'clubs/mfgo';
  await put(c, { name: 'Modellfluggruppe Oberriet', shortName: 'MFGO', color: '#E30613', debtLimit: 10000, twint: '079 000 00 00', contact: 'Kurt Kassier' });
  for (const [id, lastName, firstName, role] of PEOPLE) {
    const email = `${id}@example.ch`;
    await call(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, 'POST', { localId: `u-${id}`, email, password: PASSWORD, emailVerified: true });
    await put(`${c}/members/m-${id}`, { lastName, firstName, email, phone: '', role, active: true, reference: `MFGO-${id}`, feeExempt: false });
    await put(`${c}/directory/m-${id}`, { lastName, firstName, active: true });
    await put(`${c}/access/${email}`, { email, memberId: `m-${id}`, role });
  }
  await put(`${c}/storageLocations/kuehl`, { name: 'Kühlschrank', active: true });
  await put(`${c}/pickupLocations/platz`, { name: 'Flugplatz', active: true, storageLocationId: 'kuehl' });
  await put(`${c}/products/bier`, { name: 'Quöllfrisch', category: 'Bier/Saft', price: 250, color: '#8A6A10', active: true, sortOrder: 1, unit: 'Flasche', minStock: { kuehl: 12 } });
  await put(`${c}/products/wasser`, { name: 'Mineral', category: 'Mineral', price: 170, color: '#2B6CB0', active: true, sortOrder: 2, unit: 'Flasche', minStock: {} });
}

export async function signIn(page: Page, id: string) {
  await page.goto('/');
  await page.getByLabel('E-Mail').fill(`${id}@example.ch`);
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText('Getränk erfassen', { exact: true })).toBeVisible();
}

export const test = base.extend<{ problems: string[] }>({
  // Jeder Test beginnt mit frischen Daten und scheitert bei Skriptfehlern oder CSP-Verstössen
  problems: [async ({ page }, use) => {
    await seed();
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => {
      // Firestore prüft ohne Verbindung google.com; dass die Policy das sperrt, ist gewollt
      if (m.text().includes('google.com/images/cleardot.gif')) return;
      if (/Content Security Policy|permission-denied|Missing or insufficient/i.test(m.text())) problems.push(m.text());
    });
    await use(problems);
    expect(problems).toEqual([]);
  }, { auto: true }]
});
export { expect };
