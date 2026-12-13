import { expect, test, type Locator, type Page } from '@playwright/test';
import { authChangeStorageKey } from '../src/lib/auth-change';

const email = process.env.SAJED_CHECKOUT_TEST_EMAIL;
const otherEmail = process.env.SAJED_CHECKOUT_TEST_OTHER_EMAIL;
const password = process.env.SAJED_CHECKOUT_TEST_PASSWORD;

async function submitSignIn(page: Page, address: string) {
  const form = page.locator('#main-content form');
  await form.getByLabel('E-Mail-Adresse').fill(address);
  await form.getByLabel('Passwort').fill(password!);
  await form.getByRole('button', { name: 'Anmelden', exact: true }).click();
}

async function signIn(page: Page, address: string) {
  await submitSignIn(page, address);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Mein Konto' })).toBeVisible();
}

async function fillAddress(group: Locator, postalCode: string) {
  for (const [label, value] of Object.entries({ Vorname: 'Erika', Nachname: 'Muster', Straße: 'Hauptstraße', Hausnummer: '12 a', Postleitzahl: postalCode, Ort: 'Dresden' }))
    await group.getByLabel(label, { exact: true }).fill(value);
}

test('keeps the guest cart through sign-in and validates checkout on desktop and mobile', async ({ page }) => {
  test.skip(!email || !password, 'Run the isolated live API runner with --checkout --chromium');
  await page.goto('/produkte/guertel');
  const purchase = page.getByRole('region', { name: 'Auswahl und Kauf' });
  await purchase.getByLabel('Farbe').selectOption('black');
  await purchase.getByLabel('Länge').selectOption('85');
  await purchase.getByRole('button', { name: 'In den Warenkorb' }).click();
  await page.getByRole('banner').getByRole('link', { name: 'Warenkorb (1 Artikel)' }).click();
  await page.getByRole('link', { name: 'Zur Kasse' }).click();
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  const summary = page.getByRole('region', { name: 'Bestellübersicht' });
  const merge = Promise.withResolvers<void>();
  const mergeStarted = Promise.withResolvers<void>();
  const profile = Promise.withResolvers<void>();
  const profileStarted = Promise.withResolvers<void>();
  await page.route('**/api/auth/me', async route => {
    profileStarted.resolve();
    await profile.promise;
    await route.continue();
  }, { times: 1 });
  await page.route('**/api/cart/merge', async route => {
    mergeStarted.resolve();
    await merge.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await submitSignIn(page, email!);
    await profileStarted.promise;
    await expect(page).toHaveURL(/\/kasse$/);
    await expect(page.getByText('Kasse wird geladen …')).toBeVisible();
    profile.resolve();
    await expect(accountLink(page)).toContainText(email!);
    await mergeStarted.promise;
    await expect(page.getByText('Kasse wird geladen …')).toBeVisible();
    await expect(summary).toHaveCount(0);
  } finally {
    profile.resolve();
    merge.resolve();
  }
  await expect(form.getByLabel('E-Mail-Adresse')).toHaveValue(email!);
  await expect(summary.getByRole('listitem')).toHaveCount(1);
  await expect(summary).toContainText('85 cm');
  await expect(summary).toContainText('1 Stück');
  await expect(summary).toContainText('19,90');
  await expect(summary).toContainText('Versandkosten werden noch nicht berechnet');
  expect((await summary.boundingBox())!.x).toBeGreaterThan((await form.boundingBox())!.x);
  await page.setViewportSize({ width: 375, height: 812 });
  expect((await summary.boundingBox())!.y).toBeGreaterThan((await form.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  const validate = form.getByRole('button', { name: 'Angaben prüfen' });
  const delivery = form.getByRole('group', { name: 'Lieferadresse' });
  await validate.click();
  await expect(delivery.getByLabel('Vorname')).toHaveAttribute('aria-invalid', 'true');
  await fillAddress(delivery, '1234');
  await validate.click();
  await expect(delivery.getByLabel('Postleitzahl')).toHaveAccessibleDescription(/fünfstellige/);
  await delivery.getByLabel('Postleitzahl').fill('01067');
  const separate = form.getByRole('checkbox', { name: 'Abweichende Rechnungsadresse' });
  await separate.check();
  const billing = form.getByRole('group', { name: 'Rechnungsadresse' });
  await validate.click();
  await expect(billing.getByLabel('Vorname')).toHaveAttribute('aria-invalid', 'true');
  await fillAddress(billing, '10115');
  await separate.uncheck();
  await separate.check();
  await expect(billing.getByLabel('Postleitzahl')).toHaveValue('10115');

  const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/checkout/validate');
  await validate.click();
  const verified = await response;
  expect(verified.status()).toBe(200);
  expect(verified.headers()['cache-control']).toContain('no-store');
  expect((await verified.json()).cart.subtotalCents).toBe(1990);
  await expect(form.getByRole('status')).toContainText('Es wurde keine Bestellung aufgegeben');
  await expect(delivery.getByLabel('Straße', { exact: true })).toHaveValue('Hauptstraße');
  expect(await page.evaluate(() => Object.values(localStorage).join(' '))).not.toContain('Hauptstraße');

  const refresh = page.waitForResponse(value => new URL(value.url()).pathname === '/api/checkout' && value.request().method() === 'GET');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await refresh;
  await expect(delivery.getByLabel('Straße', { exact: true })).toHaveValue('Hauptstraße');
  await expect(form.getByRole('status')).toContainText('Es wurde keine Bestellung aufgegeben');
  await page.getByRole('link', { name: 'Zurück zum Warenkorb' }).click();
  await expect(page).toHaveURL(/\/warenkorb$/);
  await expect(page.getByRole('list', { name: 'Artikel im Warenkorb' }).getByRole('listitem')).toHaveCount(1);
});

async function mockCheckoutRoutes(page: Page) {
  const state = {
    customerId: 'checkout-b', checkoutEmail: '', roles: ['Customer'],
    expired: false, cartExpired: false, cartUnavailable: false, profileStatus: 200,
    stock: 3, priceCents: 1990, accountRequests: 0,
    holdValidation: undefined as undefined | (() => Promise<void>),
    validationFinished: undefined as undefined | (() => void),
  };
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (!['/api/auth/me', '/api/cart', '/api/checkout', '/api/checkout/validate'].includes(path)) return route.continue();
    const customerId = state.customerId;
    const email = `${customerId}@example.test`;
    if (path === '/api/auth/me') {
      state.accountRequests++;
      const status = state.expired ? 401 : state.profileStatus;
      return route.fulfill({ status, json: status === 200 ? { customerId, email, roles: state.roles } : {} });
    }
    if (state.expired || (path === '/api/cart' && state.cartExpired)) return route.fulfill({ status: 401, json: {} });
    if (path === '/api/cart' && state.cartUnavailable) return route.fulfill({ status: 503, json: {} });
    const available = state.stock > 0;
    const subtotalCents = available ? state.priceCents : 0;
    const items = [{ variantId: 'fixture', name: 'Testartikel', options: [], quantity: 1, stock: state.stock,
      priceCents: state.priceCents, subtotalCents: available ? subtotalCents : null, availability: available ? 'available' : 'out-of-stock' }];
    const cart = { customerId, csrfToken: 'fixture-token', subtotalCents, items, quantity: 1, adjustments: [] };
    if (path === '/api/cart') return route.fulfill({ json: cart });
    const validating = path === '/api/checkout/validate';
    const issues = available ? [] : [{ code: 'out-of-stock', variantId: 'fixture' }];
    if (validating) await state.holdValidation?.();
    try { await route.fulfill({ status: validating && !available ? 409 : 200, json: { email: state.checkoutEmail || email, cart, issues } }); }
    finally { if (validating) state.validationFinished?.(); }
  });
  return state;
}

async function mockCheckout(page: Page) {
  const state = await mockCheckoutRoutes(page);
  await page.goto('/kasse');
  await expect(page.getByRole('form', { name: 'Ihre Angaben' })).toBeVisible();
  return state;
}

async function notifyAuth(page: Page, kind: 'logout' | 'login') {
  await page.evaluate(({ key, kind }) => window.dispatchEvent(new StorageEvent('storage', {
    key, newValue: JSON.stringify({ kind, at: 1 }),
  })), { key: authChangeStorageKey, kind });
}

function visibilityRefresh(page: Page) {
  return page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test('keeps address edits and the authenticated header after obsolete auth and transient cart errors', async ({ page }) => {
  const state = await mockCheckout(page);
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  const delivery = form.getByRole('group', { name: 'Lieferadresse' });
  const billing = form.getByRole('group', { name: 'Rechnungsadresse' });
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toContainText('checkout-b@example.test');
  await form.getByLabel('E-Mail-Adresse').fill('edited@example.test');
  await fillAddress(delivery, '01067');
  await form.getByRole('checkbox', { name: 'Abweichende Rechnungsadresse' }).check();
  await fillAddress(billing, '10115');

  const refreshed = page.waitForResponse('**/api/checkout');
  await notifyAuth(page, 'logout');
  await refreshed;
  await expect(form.getByLabel('E-Mail-Adresse')).toHaveValue('edited@example.test');
  await expect(delivery.getByLabel('Straße', { exact: true })).toHaveValue('Hauptstraße');
  await expect(billing.getByLabel('Postleitzahl')).toHaveValue('10115');
  expect(state.accountRequests).toBe(2);

  state.cartUnavailable = true;
  state.profileStatus = 503;
  await visibilityRefresh(page);
  await expect(page.locator('#main-content').getByRole('alert').filter({ hasText: 'Der Kundenwarenkorb ist momentan nicht erreichbar' })).toBeVisible();
  await expect(page).toHaveURL(/\/kasse$/);
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toContainText('checkout-b@example.test');
  state.cartUnavailable = false;
  state.profileStatus = 403;
  await page.getByRole('button', { name: 'Erneut versuchen' }).click();
  await expect(form.getByLabel('E-Mail-Adresse')).toHaveValue('edited@example.test');
  await expect(delivery.getByLabel('Straße', { exact: true })).toHaveValue('Hauptstraße');
  await expect(billing.getByLabel('Postleitzahl')).toHaveValue('10115');
});

test('clears customer-scoped fields on a real identity change and the header on silent expiry', async ({ page }) => {
  const state = await mockCheckout(page);
  const header = page.getByRole('banner');
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  const firstName = form.getByRole('group', { name: 'Lieferadresse' }).getByLabel('Vorname');
  await firstName.fill('Nur für B');
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toContainText('checkout-b@example.test');
  state.customerId = 'checkout-a';
  await notifyAuth(page, 'login');
  await expect(form.getByLabel('E-Mail-Adresse')).toHaveValue('checkout-a@example.test');
  await expect(firstName).toHaveValue('');
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toContainText('checkout-a@example.test');
  await firstName.fill('Nur für A');

  state.cartExpired = true;
  const rejection = page.waitForResponse(response => response.url().endsWith('/api/cart') && response.status() === 401);
  await visibilityRefresh(page);
  await rejection;
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  await expect(header.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'Abmelden' })).toHaveCount(0);
  await expect(header).not.toContainText('checkout-a@example.test');
});

test('keeps the header signed out after a checkout 401 even if the cart refresh fails', async ({ page }) => {
  const state = await mockCheckout(page);
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Mein Konto' })).toBeVisible();
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  await fillAddress(form.getByRole('group', { name: 'Lieferadresse' }), '01067');
  await page.route('**/api/checkout/validate', async route => {
    state.cartUnavailable = true;
    await route.fulfill({ status: 401, json: {} });
  }, { times: 1 });
  await form.getByRole('button', { name: 'Angaben prüfen' }).click();
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  await expect(header.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(header).not.toContainText('checkout-b@example.test');
});

test('keeps success for an equivalent cart and rejects obsolete validation after stock changes', async ({ page }) => {
  const state = await mockCheckout(page);
  const form = page.getByRole('form', { name: 'Ihre Angaben' });
  const delivery = form.getByRole('group', { name: 'Lieferadresse' });
  const submit = form.getByRole('button', { name: 'Angaben prüfen' });
  const success = form.getByRole('status').filter({ hasText: 'Es wurde keine Bestellung aufgegeben' });
  await fillAddress(delivery, '01067');
  await submit.click();
  await expect(success).toBeVisible();
  let refreshed = page.waitForResponse('**/api/checkout');
  await visibilityRefresh(page);
  await refreshed;
  await expect(success).toBeVisible();

  state.priceCents = 2000;
  await visibilityRefresh(page);
  await expect(page.getByRole('region', { name: 'Bestellübersicht' })).toContainText('20,00');
  await expect(success).toHaveCount(0);
  await submit.click();
  await expect(success).toBeVisible();

  state.stock = 0;
  await visibilityRefresh(page);
  await expect(page.getByText('Dieser Artikel ist ausverkauft.')).toBeVisible();
  await expect(submit).toBeDisabled();
  await expect(success).toHaveCount(0);
  await expect(delivery.getByLabel('Vorname')).toHaveValue('Erika');

  state.stock = 3;
  refreshed = page.waitForResponse('**/api/checkout');
  await visibilityRefresh(page);
  await refreshed;
  await expect(submit).toBeEnabled();
  await expect(success).toHaveCount(0);
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  state.holdValidation = async () => {
    started.resolve();
    await release.promise;
  };
  state.validationFinished = finished.resolve;
  try {
    await submit.click();
    await started.promise;
    state.stock = 0;
    await visibilityRefresh(page);
    await expect(page.getByText('Dieser Artikel ist ausverkauft.')).toBeVisible();
    state.stock = 3;
    await visibilityRefresh(page);
    await expect(submit).toBeEnabled();
  } finally {
    release.resolve();
  }
  await finished.promise;
  await expect(submit).toBeEnabled();
  await expect(success).toHaveCount(0);
});

test('blocks an unavailable line and shows an empty cart after removal', async ({ page }) => {
  test.skip(!otherEmail || !password, 'Run the isolated live API runner with --checkout --chromium');
  await page.goto('/kasse');
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  await signIn(page, otherEmail!);
  const summary = page.getByRole('region', { name: 'Bestellübersicht' });
  await expect(summary.getByRole('alert')).toContainText('Bitte passen Sie Ihren Warenkorb an');
  await expect(summary).toContainText('Checkout Testartikel');
  await expect(summary).toContainText('2 Stück');
  await expect(page.getByRole('button', { name: 'Angaben prüfen' })).toBeDisabled();
  await summary.getByRole('link', { name: 'Zum Warenkorb' }).click();
  await page.getByRole('button', { name: /Checkout Testartikel entfernen/ }).click();
  await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
  await page.goto('/kasse');
  await expect(summary.getByRole('alert')).toHaveText('Ihr Warenkorb ist leer.');
  await expect(page.getByRole('form', { name: 'Ihre Angaben' })).toHaveCount(0);
});

function checkoutForm(page: Page) {
  return page.getByRole('form', { name: 'Ihre Angaben' });
}

function accountLink(page: Page) {
  return page.getByRole('banner').getByRole('link', { name: 'Mein Konto' });
}

async function expectSignedOut(page: Page) {
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(accountLink(page)).toHaveCount(0);
  await expect(header.getByRole('button', { name: 'Abmelden' })).toHaveCount(0);
}

async function holdResponse(page: Page, path: string, response: { status: number; json?: object }) {
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const finished = Promise.withResolvers<void>();
  await page.route(path, async route => {
    started.resolve();
    await release.promise;
    try { await route.fulfill(response); }
    finally { finished.resolve(); }
  }, { times: 1 });
  return { started: started.promise, release: release.resolve, finished: finished.promise };
}

test('rechecks cookies after an obsolete logout without clearing the newer draft', async ({ page }) => {
  const state = await mockCheckoutRoutes(page);
  state.customerId = 'checkout-a';
  await page.goto('/kasse');
  const form = checkoutForm(page);
  const firstName = form.getByRole('group', { name: 'Lieferadresse' }).getByLabel('Vorname');
  await expect(accountLink(page)).toContainText('checkout-a@example.test');
  await firstName.fill('Nur für A');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'fixture-token' } }));
  const logout = page.getByRole('banner').getByRole('button', { name: 'Abmelden' });
  const delayed = await holdResponse(page, '**/api/auth/logout', { status: 401, json: {} });
  try {
    await logout.click();
    await delayed.started;
    state.customerId = 'checkout-b';
    await notifyAuth(page, 'login');
    await expect(accountLink(page)).toContainText('checkout-b@example.test');
    await expect(logout).toBeEnabled();
    await expect(firstName).toHaveValue('');
    await firstName.fill('Nur für B');
    const refreshed = page.waitForResponse('**/api/checkout');
    delayed.release();
    await refreshed;
    await expect(firstName).toHaveValue('Nur für B');
  } finally {
    delayed.release();
  }

  const genuinelyChangesCookie = await holdResponse(page, '**/api/auth/logout', { status: 204 });
  try {
    await logout.click();
    await genuinelyChangesCookie.started;
    state.customerId = 'checkout-c';
    await notifyAuth(page, 'login');
    await expect(accountLink(page)).toContainText('checkout-c@example.test');
    await firstName.fill('Nur für C');
    state.expired = true;
    genuinelyChangesCookie.release();
    await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
    await expectSignedOut(page);
  } finally {
    genuinelyChangesCookie.release();
  }

  state.expired = false;
  await notifyAuth(page, 'login');
  await page.getByRole('banner').getByRole('link', { name: 'Warenkorb (1 Artikel)' }).click();
  await page.getByRole('link', { name: 'Zur Kasse' }).click();
  await expect(firstName).toHaveValue('');
});

test('shares a current profile 401 with checkout and discards a delayed cart success', async ({ page }) => {
  const state = await mockCheckout(page);
  const cart = {
    customerId: state.customerId, quantity: 1, subtotalCents: 1990,
    items: [{ variantId: 'fixture', name: 'Testartikel', options: [], quantity: 1, stock: 3,
      priceCents: 1990, subtotalCents: 1990, availability: 'available' }],
    adjustments: [], csrfToken: 'fixture-token',
  };
  const delayed = await holdResponse(page, '**/api/cart', { status: 200, json: cart });
  try {
    await visibilityRefresh(page);
    await delayed.started;
    state.profileStatus = 401;
    await notifyAuth(page, 'logout');
    await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
    await expectSignedOut(page);
  } finally {
    delayed.release();
  }
  await delayed.finished;
  await expectSignedOut(page);
  await expect(checkoutForm(page)).toHaveCount(0);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Warenkorb (0 Artikel)' })).toBeVisible();
});

test('signs out when the cart mutation recovery GET returns 401', async ({ page }) => {
  const state = await mockCheckout(page);
  await page.getByRole('link', { name: 'Zurück zum Warenkorb' }).click();
  await page.route('**/api/cart/items/fixture', route => {
    state.cartExpired = true;
    return route.fulfill({ status: 400, json: { detail: 'Die Menge konnte nicht geändert werden.' } });
  }, { times: 1 });
  const recovery = page.waitForResponse(response => response.url().endsWith('/api/cart') && response.status() === 401);
  await page.getByRole('button', { name: 'Testartikel entfernen' }).click();
  await recovery;
  await expectSignedOut(page);
  await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
});

for (const status of [200, 401]) {
  test('discards obsolete profile HTTP ' + status + ' after a newer session is confirmed', async ({ page }) => {
    const state = await mockCheckout(page);
    const delayed = await holdResponse(page, '**/api/auth/me', {
      status, json: { customerId: 'checkout-b', email: 'old@example.test', roles: ['Customer'] },
    });
    try {
      await notifyAuth(page, 'logout');
      await delayed.started;
      state.customerId = 'checkout-a';
      await notifyAuth(page, 'login');
      await expect(accountLink(page)).toContainText('checkout-a@example.test');
      await expect(checkoutForm(page).getByLabel('E-Mail-Adresse')).toHaveValue('checkout-a@example.test');
    } finally {
      delayed.release();
    }
    await delayed.finished;
    await expect(accountLink(page)).toContainText('checkout-a@example.test');
    await expect(page).toHaveURL(/\/kasse$/);
  });
}

test('renders a healthy profile when cart fails and retries an unresolved profile on visibility', async ({ page }) => {
  const state = await mockCheckoutRoutes(page);
  state.cartUnavailable = true;
  await page.goto('/konto');
  await expect(accountLink(page)).toContainText('checkout-b@example.test');
  await expect(page.getByText('Angemeldet als checkout-b@example.test.')).toBeVisible();
  await expect(page.getByText(/Der Kundenwarenkorb ist momentan nicht erreichbar/)).toBeVisible();

  state.profileStatus = 503;
  await page.reload();
  await expect(page.getByText('Die Anmeldung konnte momentan nicht geprüft werden.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anmeldung erneut prüfen' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toHaveCount(0);
  state.profileStatus = 200;
  await visibilityRefresh(page);
  await expect(accountLink(page)).toContainText('checkout-b@example.test');
  await expect(page.getByText('Angemeldet als checkout-b@example.test.')).toBeVisible();
});

test('keeps administrator account controls and synchronizes the account page across tabs', async ({ page, context }) => {
  const state = await mockCheckoutRoutes(page);
  state.roles = ['Administrator'];
  await page.goto('/kasse');
  await expect(accountLink(page)).toContainText('checkout-b@example.test');
  await expect(page.getByText('Dieses Konto hat keinen Kundenwarenkorb.', { exact: true })).toBeVisible();
  await expect(checkoutForm(page)).toHaveCount(0);
  await accountLink(page).click();
  await expect(page.getByText('Angemeldet als checkout-b@example.test.')).toBeVisible();

  const otherTab = await context.newPage();
  try {
    await otherTab.goto('/robots.txt');
    state.roles = ['Customer'];
    state.customerId = 'checkout-a';
    await otherTab.evaluate(key => localStorage.setItem(key, JSON.stringify({ kind: 'login', at: 1 })), authChangeStorageKey);
    await expect(accountLink(page)).toContainText('checkout-a@example.test');
    await expect(page.getByText('Angemeldet als checkout-a@example.test.')).toBeVisible();
    await expect(page.getByText('Angemeldet als checkout-b@example.test.')).toHaveCount(0);
    state.expired = true;
    await otherTab.evaluate(key => localStorage.setItem(key, JSON.stringify({ kind: 'logout', at: 2 })), authChangeStorageKey);
    await expectSignedOut(page);
    await expect(page.getByText('Angemeldet als checkout-a@example.test.')).toHaveCount(0);
    await expect(page.getByText('Bitte melde dich an, um dein Konto zu sehen.')).toBeVisible();
  } finally {
    await otherTab.close();
  }
});

test('clears success for a changed default email and preserves an explicitly edited email', async ({ page }) => {
  const state = await mockCheckout(page);
  const form = checkoutForm(page);
  const contact = form.getByLabel('E-Mail-Adresse');
  const submit = form.getByRole('button', { name: 'Angaben prüfen' });
  const success = form.getByText(/Es wurde keine Bestellung aufgegeben/);
  await fillAddress(form.getByRole('group', { name: 'Lieferadresse' }), '01067');
  await submit.click();
  await expect(success).toBeVisible();

  state.checkoutEmail = 'updated@example.test';
  await visibilityRefresh(page);
  await expect(contact).toHaveValue('updated@example.test');
  await expect(success).toHaveCount(0);
  state.checkoutEmail = 'checkout-b@example.test';
  await visibilityRefresh(page);
  await expect(contact).toHaveValue('checkout-b@example.test');
  await expect(success).toHaveCount(0);

  await contact.fill('edited@example.test');
  await submit.click();
  await expect(success).toBeVisible();
  state.checkoutEmail = 'another@example.test';
  const refreshed = page.waitForResponse('**/api/checkout');
  await visibilityRefresh(page);
  await refreshed;
  await expect(contact).toHaveValue('edited@example.test');
  await expect(success).toBeVisible();
});

test('keeps the confirmed session on invalid credentials and rechecks obsolete login success', async ({ page }) => {
  const state = await mockCheckoutRoutes(page);
  await page.goto('/anmelden?weiter=%2Fkasse');
  await expect(accountLink(page)).toContainText('checkout-b@example.test');
  const login = page.locator('#main-content form');
  await login.getByLabel('E-Mail-Adresse').fill('checkout-b@example.test');
  await login.getByLabel('Passwort').fill('Fixture-only-password!');
  const submit = login.getByRole('button', { name: 'Anmelden', exact: true });
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'fixture-token' } }));
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401, json: {} }), { times: 1 });
  await submit.click();
  await expect(login.getByRole('alert')).toBeVisible();
  await expect(accountLink(page)).toContainText('checkout-b@example.test');

  const delayed = await holdResponse(page, '**/api/auth/login', {
    status: 200, json: { customerId: 'checkout-b', roles: ['Customer'] },
  });
  try {
    await submit.click();
    await delayed.started;
    state.customerId = 'checkout-a';
    await notifyAuth(page, 'login');
    await expect(accountLink(page)).toContainText('checkout-a@example.test');
    const recheck = page.waitForResponse('**/api/auth/me');
    delayed.release();
    await recheck;
    await expect(submit).toBeEnabled();
    await expect(accountLink(page)).toContainText('checkout-a@example.test');
    await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  } finally {
    delayed.release();
  }
});

test('preserves the checkout draft when a logout 401 arrives after the same customer signs in again', async ({ page, context }) => {
  const state = await mockCheckout(page);
  await expect(accountLink(page)).toContainText('checkout-b@example.test');
  const firstName = checkoutForm(page).getByRole('group', { name: 'Lieferadresse' }).getByLabel('Vorname');
  await page.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'fixture-token' } }));
  const delayed = await holdResponse(page, '**/api/auth/logout', { status: 401, json: {} });
  const tab = await context.newPage();
  try {
    await mockCheckoutRoutes(tab);
    await tab.route('**/api/auth/csrf', route => route.fulfill({ json: { token: 'fixture-token' } }));
    await tab.route('**/api/auth/login', route => route.fulfill({
      headers: { 'set-cookie': 'sajed.auth=checkout-renewed; Path=/; HttpOnly' },
      json: { customerId: 'checkout-b', email: 'checkout-b@example.test', roles: ['Customer'] },
    }));
    await tab.goto('/anmelden');
    await expect(accountLink(tab)).toContainText('checkout-b@example.test');
    await page.getByRole('banner').getByRole('button', { name: 'Abmelden' }).click();
    await delayed.started;

    const renewed = page.waitForResponse('**/api/checkout');
    const login = tab.locator('#main-content form');
    await login.getByLabel('E-Mail-Adresse').fill('checkout-b@example.test');
    await login.getByLabel('Passwort').fill('Checkout-fixture-only!');
    await login.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(tab).toHaveURL(/\/$/);
    await renewed;
    expect((await context.cookies()).find(cookie => cookie.name === 'sajed.auth')?.value).toBe('checkout-renewed');

    await firstName.fill('Neuer Entwurf');
    const rechecked = page.waitForResponse('**/api/checkout');
    delayed.release();
    await rechecked;
    await expect(page).toHaveURL(/\/kasse$/);
    await expect(accountLink(page)).toContainText('checkout-b@example.test');
    await expect(firstName).toHaveValue('Neuer Entwurf');
  } finally {
    delayed.release();
    await tab.close();
  }

  await page.route('**/api/auth/logout', route => {
    state.expired = true;
    return route.fulfill({ status: 204 });
  }, { times: 1 });
  await page.getByRole('banner').getByRole('button', { name: 'Abmelden' }).click();
  await expect(page).toHaveURL(/\/anmelden\?weiter=%2Fkasse$/);
  await expectSignedOut(page);
  state.expired = false;
  await notifyAuth(page, 'login');
  await page.getByRole('banner').getByRole('link', { name: 'Warenkorb (1 Artikel)' }).click();
  await page.getByRole('link', { name: 'Zur Kasse' }).click();
  await expect(firstName).toHaveValue('');
});

for (const kind of ['guest', 'customer'] as const) {
  test('loads the ' + kind + ' cart while another tab’s profile request is pending', async ({ page, context }) => {
    const delayed = await holdResponse(page, '**/api/auth/me', { status: 503, json: {} });
    await page.goto('/warenkorb');
    await delayed.started;
    const tab = await context.newPage();
    try {
      if (kind === 'customer') await mockCheckoutRoutes(tab);
      await tab.goto('/warenkorb');
      if (kind === 'customer') {
        await expect(accountLink(tab)).toContainText('checkout-b@example.test');
        await expect(tab.getByRole('button', { name: 'Testartikel entfernen' })).toBeVisible();
      } else {
        await expectSignedOut(tab);
        await expect(tab.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
      }
    } finally {
      delayed.release();
      await tab.close();
    }
  });
}
