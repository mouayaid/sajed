import { expect, test } from '@playwright/test';

const results = (page: import('@playwright/test').Page) => page.getByRole('main').getByRole('article');

test('searches by name, keeps the URL state, and supports browser history', async ({ page }) => {
  await page.goto('/produkte?q=g%C3%BCrtel');
  await expect(page).toHaveURL('/produkte?q=g%C3%BCrtel');
  await expect(page.getByText('Suchergebnisse für „gürtel“')).toBeVisible();
  await expect(results(page)).toHaveCount(1);
  await expect(results(page).getByRole('heading', { name: 'Gürtel' })).toBeVisible();

  await page.goto('/produkte');
  await page.goBack();
  await expect(page).toHaveURL('/produkte?q=g%C3%BCrtel');
  await expect(results(page)).toHaveCount(1);
  await page.goForward();
  await expect(page).toHaveURL('/produkte');
});

test('matches German spelling equivalents, attributes, categories, and active SKUs', async ({ page }) => {
  await page.goto('/produkte?q=Kopfhoerer');
  await expect(results(page).getByRole('heading', { name: 'Bluetooth-Kopfhörer' })).toBeVisible();
  await page.goto('/produkte?q=Bambus');
  await expect(results(page).getByRole('heading', { name: 'Bambus-Organizer' })).toBeVisible();
  await page.goto('/produkte?q=SAJ-0801');
  await expect(results(page).getByRole('heading', { name: 'Gürtel' })).toBeVisible();
  await page.goto('/produkte?q=SAJ-0104');
  await expect(page.getByText(/Keine Produkte für/)).toBeVisible();
});

test('combines search with filters and sorting and normalizes bounded input', async ({ page }) => {
  await page.goto('/produkte?q=baumwolle&inStock=true&sort=price-desc');
  await expect(page).toHaveURL('/produkte?q=baumwolle&inStock=true&sort=price-desc');
  await expect(page.getByText('Suchergebnisse für „baumwolle“')).toBeVisible();
  await expect(results(page).count()).resolves.toBeGreaterThan(0);
  await page.goto(`/produkte?q=${'x'.repeat(200)}`);
  await expect(page).toHaveURL(/\/produkte\?q=x{128}$/);
});

test('shows a German no-results state and clears only the search', async ({ page }) => {
  await page.goto('/produkte?q=不存在&inStock=true');
  await expect(page.getByText('Keine Produkte für „不存在“ gefunden.')).toBeVisible();
  const clear = page.getByRole('link', { name: 'Suche löschen' });
  await expect(clear).toHaveAttribute('href', '/produkte?inStock=true');
  await clear.click();
  await expect(page).toHaveURL('/produkte?inStock=true');
});

test('provides the same search form in the mobile navigation', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile navigation coverage.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Menü öffnen' }).click();
  const drawer = page.getByRole('dialog');
  const search = drawer.getByRole('searchbox', { name: 'Produkte suchen' });
  await search.fill('Tasse');
  await search.press('Enter');
  await expect(page).toHaveURL('/produkte?q=Tasse');
  await expect(page.getByRole('heading', { name: 'Keramik-Tasse' })).toBeVisible();
});
