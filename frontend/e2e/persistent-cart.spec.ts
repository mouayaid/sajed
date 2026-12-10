import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const emailA = process.env.SAJED_CART_TEST_EMAIL;
const emailB = process.env.SAJED_CART_TEST_OTHER_EMAIL;
const mailDir = process.env.SAJED_AUTH_TEST_MAIL_DIR;
const password = 'Cart-browser-Initial-42!';
const belt85 = 'var_0801';
const belt95 = 'var_0802';

function cartLink(page: Page, count: number) {
  return page.getByRole('banner').getByRole('link', { name: `Warenkorb (${count} Artikel)`, exact: true });
}

async function csrf(request: APIRequestContext) {
  const result = await request.get('/api/auth/csrf');
  expect(result.ok()).toBe(true);
  return { 'X-CSRF-TOKEN': (await result.json()).token };
}

async function confirmFixture(request: APIRequestContext, email: string, directory: string) {
  const headers = await csrf(request);
  expect((await request.post('/api/auth/register', { headers, data: { email, password } })).status()).toBe(202);
  for (const name of await readdir(directory)) {
    const message = JSON.parse(await readFile(join(directory, name), 'utf8'));
    if (message.address !== email || !message.body.startsWith('Bestätigungs-Token: ')) continue;
    const token = message.body.split(': ')[1];
    expect((await request.post('/api/auth/confirm-email', { headers, data: { email, token } })).status()).toBe(200);
    return;
  }
  throw new Error('Missing confirmation email for cart fixture');
}

async function signIn(page: Page, email: string) {
  await page.goto('/anmelden');
  const form = page.locator('#main-content form');
  await form.getByLabel('E-Mail-Adresse').fill(email);
  await form.getByLabel('Passwort').fill(password);
  await form.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Mein Konto' })).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole('banner').getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Anmelden', exact: true })).toBeVisible();
  await expect(cartLink(page, 0)).toBeVisible();
}

test('loses a merge response safely, restores the account cart on another device, and isolates the next account', async ({ page, browser, playwright, baseURL }) => {
  test.skip(!emailA || !emailB || !mailDir, 'Run the live PostgreSQL and Next.js runner with --cart --chromium');
  if (!emailA || !emailB || !mailDir) return;
  test.setTimeout(120_000);

  await test.step('seed an existing account cart and fill the guest cart through product controls', async () => {
    const setup = await playwright.request.newContext({ baseURL });
    try {
      await confirmFixture(setup, emailA, mailDir);
      await confirmFixture(setup, emailB, mailDir);
      expect((await setup.post('/api/auth/login', { headers: await csrf(setup), data: { email: emailA, password } })).status()).toBe(200);
      const result = await setup.get('/api/cart');
      expect(result.status()).toBe(200);
      expect(result.headers()['cache-control']).toContain('no-store');
      const { csrfToken } = await result.json();
      expect((await setup.post('/api/cart/items', { headers: { 'X-CSRF-TOKEN': csrfToken }, data: { variantId: belt85, quantity: 1 } })).status()).toBe(200);
    } finally {
      await setup.dispose();
    }

    await page.goto('/produkte/guertel');
    const purchase = page.getByRole('region', { name: 'Auswahl und Kauf' });
    await purchase.getByLabel('Farbe').selectOption('black');
    await purchase.getByLabel('Länge').selectOption('85');
    await purchase.getByRole('spinbutton').fill('2');
    await purchase.getByRole('button', { name: 'In den Warenkorb' }).click();
    await expect(cartLink(page, 2)).toBeVisible();
    await purchase.getByLabel('Länge').selectOption('95');
    await purchase.getByRole('button', { name: 'In den Warenkorb' }).click();
    await expect(cartLink(page, 3)).toBeVisible();
  });

  await test.step('retain guest items after an unacknowledged merge and reuse the same key', async () => {
    const attempts: string[] = [];
    await page.route('**/api/cart/merge', async route => {
      attempts.push(route.request().postDataJSON().mergeId);
      if (attempts.length > 1) return route.continue();
      const committed = await route.fetch();
      expect(committed.status()).toBe(200);
      await route.fulfill({ status: 503, json: { message: 'Simulated lost acknowledgement' } });
    });
    await signIn(page, emailA);
    await page.getByRole('banner').getByRole('link', { name: /^Warenkorb/ }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Die Zusammenführung konnte nicht bestätigt werden' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('sajed.cart') ?? '{}').items)).toEqual([
      { variantId: belt85, quantity: 2 }, { variantId: belt95, quantity: 1 },
    ]);
    await page.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(cartLink(page, 4)).toBeVisible();
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toBe(attempts[1]);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('sajed.cart'))).toBeNull();
    const lines = page.getByRole('list', { name: 'Artikel im Warenkorb' }).getByRole('listitem');
    await expect(lines).toHaveCount(2);
    await expect(lines.filter({ hasText: '85 cm' })).toContainText('59,70\u00a0€');
    await page.reload();
    await expect(cartLink(page, 4)).toBeVisible();
  });

  await test.step('load the cart in a separate browser context and edit it as a customer', async () => {
    const device = await browser.newContext({ baseURL });
    try {
      const otherPage = await device.newPage();
      await signIn(otherPage, emailA);
      await expect(cartLink(otherPage, 4)).toBeVisible();
      await cartLink(otherPage, 4).click();
      const long = otherPage.getByRole('listitem').filter({ hasText: '95 cm' });
      await long.getByRole('button', { name: /Menge erhöhen/ }).click();
      await expect(cartLink(otherPage, 5)).toBeVisible();
      await long.getByRole('button', { name: /entfernen/ }).click();
      await expect(cartLink(otherPage, 3)).toBeVisible();

      await otherPage.goto('/produkte/guertel');
      const purchase = otherPage.getByRole('region', { name: 'Auswahl und Kauf' });
      await purchase.getByLabel('Farbe').selectOption('black');
      await purchase.getByLabel('Länge').selectOption('85');
      await purchase.getByRole('button', { name: 'In den Warenkorb' }).click();
      await expect(cartLink(otherPage, 4)).toBeVisible();
    } finally {
      await device.close();
    }
    await page.reload();
    await expect(cartLink(page, 4)).toBeVisible();
  });

  await test.step('log out to an empty guest cart and keep the next account isolated', async () => {
    await signOut(page);
    await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
    await signIn(page, emailB);
    await cartLink(page, 0).click();
    await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
    await signOut(page);
    await signIn(page, emailA);
    await expect(cartLink(page, 4)).toBeVisible();
  });
});
