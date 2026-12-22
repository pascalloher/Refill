import { count, expect, PASSWORD, signIn, test } from './fixtures';

const balance = '.balance-card .amount';

test('Bier erfassen und rückgängig machen', async ({ page }) => {
  await signIn(page, 'anna');
  await page.getByRole('button', { name: /Quöllfrisch buchen/ }).click();
  await page.getByRole('button', { name: /Quöllfrisch buchen/ }).click();
  await expect(page.locator(balance)).toHaveText('CHF 5.00');
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator(balance)).toHaveText('CHF 0.00');
  await expect.poll(() => count('clubs/mfgo/transactions')).toBe(4);
});

test('ohne Empfang erfassen, später übertragen', async ({ page, context }) => {
  await signIn(page, 'anna');
  await expect(page.getByRole('button', { name: /Mineral buchen/ })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/Offline/)).toBeVisible();
  await page.getByRole('button', { name: /Mineral buchen/ }).click();
  await expect(page.locator(balance)).toHaveText('CHF 1.70');
  expect(await count('clubs/mfgo/transactions')).toBe(0);
  await context.setOffline(false);
  await expect.poll(() => count('clubs/mfgo/transactions'), { timeout: 30000 }).toBe(1);
});

test('Helfer erfasst für ein anderes Mitglied', async ({ page }) => {
  await signIn(page, 'helga');
  await page.getByLabel('Erfassen für').selectOption({ label: 'Müller Anna' });
  await page.getByRole('button', { name: /Quöllfrisch buchen/ }).click();
  await expect.poll(() => count('clubs/mfgo/transactions')).toBe(1);
  await expect(page.locator(balance)).toHaveCount(0);
});

test('Mitglied kommt nicht in die Verwaltung', async ({ page }) => {
  await signIn(page, 'anna');
  await page.goto('/c/mfgo/admin/members');
  await expect(page.getByText('Getränk erfassen', { exact: true })).toBeVisible();
});

test('fremder Verein zeigt eine klare Meldung', async ({ page }) => {
  await signIn(page, 'anna');
  await page.goto('/q/andere/theke');
  await expect(page.getByText('Du hast keinen Zugang zu diesem Verein')).toBeVisible();
});

test('Konto löschen', async ({ page }) => {
  await signIn(page, 'anna');
  await page.getByRole('link', { name: 'Konto' }).click();
  await page.getByText('Konto löschen').click();
  await page.getByLabel('Passwort zur Bestätigung').fill('falsches-passwort');
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click();
  await expect(page.getByText('Das Passwort stimmt nicht.')).toBeVisible();
  await page.getByLabel('Passwort zur Bestätigung').fill(PASSWORD);
  await page.getByRole('button', { name: 'Konto endgültig löschen' }).click();
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
  expect(await count('clubs/mfgo/access')).toBe(2);
});

test('Anmeldeseite passt auch mit Vorschau-Balken auf den Bildschirm', async ({ page }) => {
  for (const size of [{ width: 412, height: 780 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.getByText(/^Vorschau e2e/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  }
});

test('neues Konto muss die E-Mail bestätigen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await page.getByLabel('E-Mail').fill('neu@example.ch');
  await page.getByLabel('Passwort').fill(PASSWORD);
  await page.getByRole('button', { name: 'Konto erstellen' }).click();
  await expect(page.getByRole('heading', { name: 'E-Mail bestätigen' })).toBeVisible();
});
