import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { authChangeStorageKey } from '../src/lib/auth-change';

const email = process.env.SAJED_ORDER_TEST_EMAIL;
const otherEmail = process.env.SAJED_ORDER_TEST_OTHER_EMAIL;
const password = process.env.SAJED_ORDER_TEST_PASSWORD;
const cartVersion = 'A'.repeat(64);
const orderNumber = 'SAJED-0123456789ABCDEF0123';

async function signIn(request: APIRequestContext, address: string) {
  const csrf = await request.get('/api/auth/csrf');
  expect(csrf.ok()).toBe(true);
  const { token } = await csrf.json();
  const response = await request.post('/api/auth/login', {
    data: { email: address, password }, headers: { 'x-csrf-token': token },
  });
  expect(response.status()).toBe(200);
}

async function validate(page: Page) {
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  await expect(form.getByRole('button', { name: 'Bestellung vorbereiten' })).toHaveCount(0);
  const delivery = form.getByRole('group', { name: 'Lieferadresse' });
  for (const [label, value] of Object.entries({
    Vorname: 'Ada', Nachname: 'Muster', Straße: 'Teststraße', Hausnummer: '1', Postleitzahl: '01067', Ort: 'Dresden',
  })) await delivery.getByLabel(label, { exact: true }).fill(value);
  await form.getByRole('button', { name: 'Angaben prüfen' }).click();
  await expect(form.getByRole('button', { name: 'Bestellung vorbereiten' })).toBeEnabled();
  return form;
}

test('prepares one live order after a lost response and displays only the owner’s saved summary', async ({ page, browser }) => {
  test.skip(!email || !otherEmail || !password, 'Run the isolated API runner with --orders --chromium');
  await signIn(page.request, email!);
  await page.goto('/kasse');
  const form = await validate(page);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const keys: string[] = [];
  const responses: number[] = [];
  await page.route('**/api/orders', async route => {
    keys.push(route.request().headers()['idempotency-key']);
    const upstream = await route.fetch();
    responses.push(upstream.status());
    if (keys.length === 1) {
      started.resolve();
      await release.promise;
      await route.abort('connectionreset');
    } else {
      await route.fulfill({ response: upstream });
    }
  });
  try {
    await form.getByRole('button', { name: 'Bestellung vorbereiten' }).click();
    await started.promise;
    await expect(form).toHaveAttribute('aria-busy', 'true');
    await expect(form.getByRole('button', { name: 'Bestellung wird vorbereitet …' })).toBeDisabled();
    await expect(form.getByRole('button', { name: 'Angaben prüfen' })).toBeDisabled();
    expect(keys).toHaveLength(1);
  } finally {
    release.resolve();
  }
  await expect(form.getByRole('alert')).toContainText('Die Bestellung konnte nicht vorbereitet werden');
  await form.getByRole('button', { name: 'Bestellung vorbereiten' }).click();
  await expect(page).toHaveURL(/\/bestellungen\/SAJED-[A-F0-9]{20}$/);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
  expect(responses).toEqual([201, 200]);
  const summaryUrl = page.url();
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Bestellvorbereitung' })).toBeVisible();
  await expect(main.getByText('Zahlung ausstehend')).toBeVisible();
  await expect(main.getByText('Die Zahlung wurde noch nicht abgeschlossen.', { exact: false })).toBeVisible();
  const items = main.getByRole('region', { name: 'Artikel' });
  await expect(items.getByRole('listitem')).toHaveCount(1);
  await expect(items).toContainText('85 cm');
  await expect(items).toContainText('2 Stück');
  await expect(items).toContainText('19,90');
  await expect(items.getByRole('listitem')).toContainText('39,80');
  await expect(main.getByRole('region', { name: 'Lieferadresse' })).toContainText('Teststraße');
  await expect(main.getByRole('region', { name: 'Rechnungsadresse' })).toContainText('Teststraße');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Warenkorb (2 Artikel)' })).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(summaryUrl);
  await expect(main.getByText('Zahlung ausstehend')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const other = await browser.newContext({ baseURL: new URL(summaryUrl).origin });
  try {
    const otherPage = await other.newPage();
    await signIn(otherPage.request, otherEmail!);
    await otherPage.goto(summaryUrl);
    await expect(otherPage.getByRole('main').getByRole('alert')).toHaveText('Die Bestellung wurde nicht gefunden.');
    await expect(otherPage.getByText('Teststraße', { exact: false })).toHaveCount(0);
  } finally {
    await other.close();
  }
});

async function fixtureCheckout(page: Page) {
  const state = { customerId: 'order-a', price: 1990, stock: 5 };
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const { customerId, price, stock } = state;
    const address = `${customerId}@example.test`;
    const available = stock > 0;
    const cart = { customerId, csrfToken: 'fixture-token', subtotalCents: available ? price : 0, quantity: 1,
      adjustments: [], items: [{ variantId: 'fixture', name: 'Testartikel', options: [], quantity: 1,
        priceCents: price, subtotalCents: available ? price : null, stock, availability: available ? 'available' : 'out-of-stock' }] };
    if (path === '/api/auth/me') return route.fulfill({ json: { customerId, email: address, roles: ['Customer'] } });
    if (path === '/api/cart') return route.fulfill({ json: cart });
    if (path === '/api/checkout' || path === '/api/checkout/validate') return route.fulfill({ json: {
      email: address, cart, cartVersion, issues: available ? [] : [{ code: 'out-of-stock', variantId: 'fixture' }],
    } });
    return route.continue();
  });
  await page.goto('/kasse');
  const form = await validate(page);
  return { state, form };
}

for (const priceChanged of [true, false]) {
  test('requires fresh validation after a ' + (priceChanged ? 'price change' : 'stock conflict'), async ({ page }) => {
    const { state, form } = await fixtureCheckout(page);
    await page.route('**/api/orders', route => {
      if (priceChanged) state.price = 2500;
      else state.stock = 0;
      return route.fulfill({ status: 409, json: {
        code: priceChanged ? 'checkout_changed' : 'cart_invalid', message: 'Bitte prüfen Sie Ihren Warenkorb erneut.',
      } });
    }, { times: 1 });
    await form.getByRole('button', { name: 'Bestellung vorbereiten' }).click();
    await expect(page.getByRole('main').getByText('Bitte prüfen Sie Ihren Warenkorb erneut.')).toBeVisible();
    await expect(form.getByRole('button', { name: 'Bestellung vorbereiten' })).toHaveCount(0);
    if (priceChanged) {
      await expect(page.getByRole('region', { name: 'Bestellübersicht' })).toContainText('25,00');
      await expect(form.getByLabel('Straße', { exact: true })).toHaveValue('Teststraße');
    } else {
      await expect(form.getByRole('button', { name: 'Angaben prüfen' })).toBeDisabled();
    }
  });
}

test('expired order submission clears checkout and returns to sign-in', async ({ page }) => {
  const { form } = await fixtureCheckout(page);
  await page.route('**/api/orders', route => route.fulfill({ status: 401, json: {} }));
  await form.getByRole('button', { name: 'Bestellung vorbereiten' }).click();
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(form).toHaveCount(0);
});

test('a customer switch discards the previous order response and draft', async ({ page }) => {
  const { state, form } = await fixtureCheckout(page);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const answered = Promise.withResolvers<void>();
  await page.route('**/api/orders', async route => {
    started.resolve();
    await release.promise;
    try { await route.fulfill({ status: 201, json: { orderNumber } }); }
    finally { answered.resolve(); }
  });
  try {
    await form.getByRole('button', { name: 'Bestellung vorbereiten' }).click();
    await started.promise;
    state.customerId = 'order-b';
    await page.evaluate(key => window.dispatchEvent(new StorageEvent('storage', { key })), authChangeStorageKey);
    await expect(form.getByLabel('E-Mail-Adresse')).toHaveValue('order-b@example.test');
    await expect(form.getByLabel('Straße', { exact: true })).toHaveValue('');
  } finally {
    release.resolve();
  }
  await answered.promise;
  await expect(page).toHaveURL(/\/kasse$/);
  await expect(page.getByText(orderNumber, { exact: true })).toHaveCount(0);
});
