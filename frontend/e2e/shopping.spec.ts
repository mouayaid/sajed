import { expect, test, type Page } from '@playwright/test';

const belt = '/produkte/guertel';
const basket = '/produkte/aufbewahrungskorb';
const organizer = '/produkte/bambus-organizer';
const cartPath = '/warenkorb';

function purchase(page: Page) {
  return page.getByRole('region', { name: 'Auswahl und Kauf' });
}

function headerCart(page: Page, count: number) {
  return page.getByRole('banner').getByRole('link', { name: `Warenkorb (${count} Artikel)`, exact: true });
}

test('combines repeated adds, keeps sizes separate, and manages a persistent cart', async ({ page, isMobile }) => {
  await page.goto(belt);
  const buy = purchase(page);
  const add = buy.getByRole('button', { name: 'In den Warenkorb' });
  const quantity = buy.getByRole('spinbutton', { name: 'Menge' });
  await expect(add).toBeDisabled();
  await buy.getByLabel('Farbe').selectOption('black');
  await buy.getByLabel('Länge').selectOption('85');
  await expect(page.getByRole('region', { name: 'Produktdetails' })).toContainText('SAJ-0801');
  await quantity.fill('2');
  await add.click();
  await expect(buy.getByRole('status')).toHaveText('In den Warenkorb gelegt. 2 Artikel im Warenkorb.');
  await add.click();
  await expect(headerCart(page, 3)).toBeVisible();

  await buy.getByLabel('Länge').selectOption('95');
  await expect(page.getByRole('region', { name: 'Produktdetails' })).toContainText('SAJ-0802');
  await expect(quantity).toHaveAttribute('max', '2');
  await quantity.fill('2');
  await add.click();
  await expect(add).toBeDisabled();
  await expect(headerCart(page, 5)).toBeVisible();

  if (isMobile) {
    await page.getByRole('button', { name: 'Menü öffnen' }).click();
    const drawer = page.getByRole('dialog');
    await drawer.getByRole('link', { name: 'Warenkorb 5 Artikel', exact: true }).click();
    await expect(drawer).toBeHidden();
  } else {
    await headerCart(page, 5).click();
  }
  await expect(page).toHaveURL(cartPath);
  const lines = page.getByRole('list', { name: 'Artikel im Warenkorb' }).getByRole('listitem');
  await expect(lines).toHaveCount(2);
  const short = lines.filter({ hasText: '85 cm' });
  const long = lines.filter({ hasText: '95 cm' });
  await expect(short).toContainText('59,70\u00a0€');
  await expect(long).toContainText('39,80\u00a0€');
  const summary = page.getByRole('region', { name: 'Zusammenfassung' });
  await expect(summary).toContainText('99,50\u00a0€');
  await expect(summary.getByRole('link', { name: 'Zur Kasse' })).toHaveAttribute('href', '/kasse');

  await page.reload();
  await expect(headerCart(page, 5)).toBeVisible();
  await expect(lines).toHaveCount(2);
  await expect(long.getByRole('button', { name: /Menge erhöhen/ })).toBeDisabled();
  await short.getByRole('button', { name: /Menge erhöhen/ }).click();
  await expect(summary).toContainText('119,40\u00a0€');
  await expect(headerCart(page, 6)).toBeVisible();
  await short.getByRole('button', { name: /Menge verringern/ }).click();
  await expect(summary).toContainText('99,50\u00a0€');
  await long.getByRole('button', { name: /entfernen/ }).click();
  await expect(short.getByRole('button', { name: /entfernen/ })).toBeFocused();
  await expect(lines).toHaveCount(1);
  await expect(summary).toContainText('59,70\u00a0€');

  await page.getByRole('button', { name: 'Warenkorb leeren' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Warenkorb' })).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
  await expect(headerCart(page, 0)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
  await page.getByRole('link', { name: 'Weiter einkaufen' }).click();
  await expect(page).toHaveURL('/produkte');
});

test('resolves dynamic price and stock without allowing invalid or sold-out additions', async ({ page }) => {
  await page.goto(basket);
  const buy = purchase(page);
  const add = buy.getByRole('button', { name: 'In den Warenkorb' });
  await buy.getByLabel('Größe').selectOption('large');
  await expect(buy.getByText('22,90\u00a0€', { exact: true })).toBeVisible();
  await expect(buy.getByText('Ausverkauft', { exact: true })).toBeVisible();
  await expect(add).toBeDisabled();
  await expect(headerCart(page, 0)).toBeVisible();
  await buy.getByLabel('Größe').selectOption('small');
  await expect(buy.getByText('15,90\u00a0€', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Produktdetails' })).toContainText('SAJ-0301');
  const quantity = buy.getByRole('spinbutton');
  await quantity.fill('4');
  await expect(add).toBeDisabled();
  await quantity.fill('3');
  await add.click();
  await expect(headerCart(page, 3)).toBeVisible();
  await expect(add).toBeDisabled();

  await page.goto(belt);
  await buy.getByLabel('Farbe').selectOption('black');
  await buy.getByLabel('Länge').selectOption('85');
  await buy.getByLabel('Farbe').selectOption('brown');
  await expect(buy.getByLabel('Länge')).toHaveValue('');
  await expect(buy.getByRole('option', { name: '85 cm – nicht verfügbar' })).toBeDisabled();
  await expect(add).toBeDisabled();

  await page.goto('/produkte/keramik-tasse');
  await expect(buy.getByRole('option', { name: 'Terrakotta – nicht verfügbar' })).toBeDisabled();
  await page.goto('/produkte/schluesselanhaenger');
  await expect(buy.getByText('Ausverkauft', { exact: true })).toBeVisible();
  await expect(add).toBeDisabled();
  await expect(headerCart(page, 3)).toBeVisible();
});

test('restores only current catalogue merchandise from persisted storage', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sajed.cart', JSON.stringify({ version: 1, items: [
    { variantId: 'var_0201', quantity: 500, priceCents: 1, name: 'Manipuliert' },
    { variantId: 'var_0803', quantity: 1 }, { variantId: 'var_0104', quantity: 1 },
    { variantId: '__proto__', quantity: 1 },
  ] })));
  await page.goto(cartPath);
  const lines = page.getByRole('list', { name: 'Artikel im Warenkorb' }).getByRole('listitem');
  await expect(lines).toHaveCount(1);
  await expect(lines.first()).toContainText('Bambus-Organizer');
  await expect(lines.first()).toContainText('18,90\u00a0€ pro Stück');
  await expect(lines.first()).toContainText('264,60\u00a0€');
  await expect(lines.first().getByRole('button', { name: /Menge erhöhen/ })).toBeDisabled();
  await expect(page.getByText('Manipuliert')).toHaveCount(0);
  await expect(headerCart(page, 14)).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('sajed.cart')!));
  expect(saved.version).toBe(1);
  expect(saved.items).toEqual([{ variantId: 'var_0201', quantity: 14 }]);
});

test('automatically selects a single variant and keeps the cart usable on phone and desktop', async ({ page }) => {
  await page.goto(organizer);
  await expect(purchase(page).getByText('18,90\u00a0€', { exact: true })).toBeVisible();
  await purchase(page).getByRole('button', { name: 'In den Warenkorb' }).click();
  await headerCart(page, 1).click();
  const items = page.getByRole('list', { name: 'Artikel im Warenkorb' });
  const summary = page.getByRole('region', { name: 'Zusammenfassung' });
  await expect(items).toBeVisible();
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const listBox = (await items.boundingBox())!;
    const summaryBox = (await summary.boundingBox())!;
    if (width < 1024) expect(summaryBox.y).toBeGreaterThan(listBox.y + listBox.height);
    else expect(summaryBox.x).toBeGreaterThan(listBox.x + listBox.width);
    const plusBox = (await items.getByRole('button', { name: /Menge erhöhen/ }).boundingBox())!;
    expect(Math.min(plusBox.width, plusBox.height)).toBeGreaterThanOrEqual(44);
  }
});

test('does not serialize the complete catalogue on unrelated routes', async ({ page }) => {
  await page.goto('/');
  expect(await page.content()).not.toContain('"catalogue":[{"variantId"');
  await page.goto(cartPath);
  await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
});

test('announces invalid quantities and clears the message when valid', async ({ page }) => {
  await page.goto(organizer);
  const buy = purchase(page);
  const quantity = buy.getByRole('spinbutton', { name: 'Menge' });
  const add = buy.getByRole('button', { name: 'In den Warenkorb' });

  await quantity.fill('0');
  await expect(quantity).toHaveAttribute('aria-invalid', 'true');
  await expect(buy.getByRole('alert')).toHaveText('Die Menge muss mindestens 1 sein.');
  await expect(headerCart(page, 0)).toBeVisible();

  await quantity.fill('1');
  await expect(quantity).toHaveAttribute('aria-invalid', 'false');
  await expect(buy.getByRole('alert')).toHaveText('');
  await add.click();
  await expect(headerCart(page, 1)).toBeVisible();
});

test('serializes overlapping additions under the Web Locks implementation', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'Web Locks is available in Chromium for the atomic overlap check.');
  const context = await browser.newContext();
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto(organizer), second.goto(organizer)]);
  await Promise.all([
    first.getByRole('region', { name: 'Auswahl und Kauf' }).getByRole('button', { name: 'In den Warenkorb' }).click(),
    second.getByRole('region', { name: 'Auswahl und Kauf' }).getByRole('button', { name: 'In den Warenkorb' }).click(),
  ]);
  await second.goto(cartPath);
  await expect(second.getByRole('link', { name: 'Warenkorb (2 Artikel)', exact: true })).toBeVisible();
  await context.close();
});
