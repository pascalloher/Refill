import { count, expect, put, signIn, test } from './fixtures';

test('Barzahlung verbuchen landet im Kassabuch', async ({ page }) => {
  await signIn(page, 'kurt');
  await page.goto('/c/mfgo/admin/payments');
  await page.getByLabel(/^Mitglied/).first().selectOption({ index: 2 });
  await expect(page.getByLabel('davon Mitgliederbeitrag')).toHaveCount(0);
  await page.getByLabel('Betrag CHF').fill('20');
  await page.getByLabel(/^Art/).selectOption('cash');
  await page.getByRole('button', { name: 'Zahlung verbuchen' }).dblclick();
  await expect(page.getByText(/CHF 20\.00 für .* verbucht/)).toBeVisible();
  expect(await count('clubs/mfgo/transactions')).toBe(1);
  expect(await count('clubs/mfgo/cashBook')).toBe(1);
});

test('Einkauf verbuchen erhöht das Inventar', async ({ page }) => {
  await signIn(page, 'kurt');
  await page.goto('/c/mfgo/admin/purchases');
  await page.getByRole('button', { name: 'Einkauf erfassen' }).click();
  await page.getByLabel('Lieferant').fill('Landi');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByLabel(/^Menge/).fill('24');
  await page.getByLabel('Betrag CHF').fill('31.20');
  await page.getByRole('button', { name: 'Freigeben und einlagern' }).click();
  await expect(page.locator('.dialog .error')).toHaveCount(0);
  await expect(page.locator('.dialog')).toHaveCount(0);
  await expect(page.getByText('verbucht', { exact: true })).toBeVisible();
  await page.goto('/c/mfgo/admin/inventory');
  await expect(page.getByRole('row', { name: /Quöllfrisch/ })).toContainText('24');
});

test('Depot: beim Einkauf berechnet, bei der Rückgabe gutgeschrieben', async ({ page }) => {
  await signIn(page, 'kurt');
  await page.goto('/c/mfgo/admin/products');
  await page.getByRole('row', { name: /Quöllfrisch/ }).click();
  await page.getByLabel('Pro Flasche CHF').fill('0.30');
  await page.getByLabel('Flaschen pro Gebinde').fill('24');
  await page.getByLabel('Pro leeres Gebinde CHF').fill('5');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.locator('.dialog')).toHaveCount(0);
  await page.goto('/c/mfgo/admin/purchases');
  await page.getByRole('button', { name: 'Einkauf erfassen' }).click();
  await page.getByLabel('Lieferant').fill('Landi');
  await page.getByRole('button', { name: 'Position hinzufügen' }).click();
  await page.getByLabel(/^Menge/).fill('48');
  await page.getByLabel('Betrag ohne Depot CHF').fill('60');
  await expect(page.getByText('Depot CHF 24.40 (48 Flaschen, 2 Gebinde)')).toBeVisible();
  await page.getByRole('button', { name: 'Leergut hinzufügen' }).click();
  await page.getByLabel('Leere Flaschen').fill('20');
  await page.getByLabel('Leere Gebinde').fill('1');
  await expect(page.getByText('Gutschrift CHF 11.00')).toBeVisible();
  await expect(page.locator('.dialog')).toContainText('CHF 73.40');
  await page.getByRole('button', { name: 'Freigeben und einlagern' }).click();
  await expect(page.getByText('verbucht', { exact: true })).toBeVisible();
  await page.goto('/c/mfgo/admin/inventory');
  await expect(page.getByText('Depot beim Händler: CHF 13.40')).toBeVisible();
});

test('Mitgliederbeiträge einschalten', async ({ page }) => {
  await signIn(page, 'kurt');
  await page.goto('/c/mfgo/admin/settings');
  await page.getByLabel('Mitgliederbeiträge verwalten').check();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await page.goto('/c/mfgo/admin/payments');
  await expect(page.getByLabel('davon Mitgliederbeitrag')).toBeVisible();
});

test('Logo hochladen', async ({ page }) => {
  await signIn(page, 'kurt');
  await page.goto('/c/mfgo/admin/settings');
  await page.locator('input[type=file]').setInputFiles('public/icon-192.png');
  await expect(page.getByText('Logo gespeichert.')).toBeVisible();
  await expect(page.locator('.content .logo img')).toBeVisible();
});

const PAGES = ['overview', 'members', 'payments', 'cashbook', 'purchases', 'inventory', 'products', 'helper-days', 'reports', 'settings'];

for (const scheme of ['light', 'dark'] as const) {
  test(`alle Seiten öffnen (${scheme})`, async ({ page }) => {
    test.setTimeout(120000);
    const now = Date.now();
    const booking = (memberId: string, quantity: number, daysAgo: number) => ({
      type: 'consumption', memberId, productId: 'bier', productName: 'Quöllfrisch', quantity, price: 250, amount: 250 * quantity,
      pickupLocationId: 'platz', storageLocationId: 'kuehl', helperDayId: null, createdBy: 'u-kurt',
      createdAt: new Date(now - daysAgo * 86400e3), clientTime: new Date(now - daysAgo * 86400e3)
    });
    await put('clubs/mfgo/transactions/t1', booking('m-anna', 3, 1));
    await put('clubs/mfgo/transactions/t2', booking('m-kurt', 48, 2));
    await put('clubs/mfgo/cashBook/k1', { date: '2026-12-20', note: 'Anfangsbestand', amount: 30000, type: 'opening', createdBy: 'u-kurt', createdAt: new Date(now) });
    await put('clubs/mfgo/helperDays/h1', { occasion: 'Platzpflege', start: new Date(now - 3600e3), end: new Date(now + 3600e3), message: '' });
    await put('clubs/mfgo/purchases/e1', {
      date: '2026-12-19', supplier: 'Landi', total: 3120, paymentMethod: 'private', paidBy: 'Ralph', receiptPath: null, status: 'posted', reimbursed: false,
      items: [{ productId: 'bier', label: '', quantity: 24, amount: 3120, storageLocationId: 'kuehl' }]
    });
    await page.emulateMedia({ colorScheme: scheme });
    await signIn(page, 'kurt');
    for (const size of [{ name: 'phone', width: 412, height: 860 }, { name: 'desktop', width: 1280, height: 860 }]) {
      await page.setViewportSize(size);
      for (const path of ['capture', 'account', ...PAGES.map((p) => `admin/${p}`)]) {
        await page.goto(`/c/mfgo/${path}`);
        await expect(page.locator('h1, .products').first()).toBeVisible();
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        await page.screenshot({ path: `e2e-screenshots/${scheme}-${size.name}-${path.replace('/', '-')}.png`, fullPage: true });
        expect(overflow, `${path} ist auf ${size.name} zu breit`).toBeLessThanOrEqual(0);
      }
    }
  });
}
