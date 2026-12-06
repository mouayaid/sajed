import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { availability, catalogue, categories, products } = storefrontText;
const basket = '/produkte/aufbewahrungskorb';
const organizer = '/produkte/bambus-organizer';
const soldOut = products.newArrivals[0];
const basketMain = 'Naturweißer Aufbewahrungskorb aus geflochtener Baumwolle';
const basketDetail = 'Detailansicht des geflochtenen Korbrands';
const organizerAlt = 'Bambus-Organizer mit drei offenen Fächern, schräg von oben';

test('renders published product information and canonical metadata', async ({ page }) => {
  const response = await page.goto(`${basket}?tag=campaign`);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Aufbewahrungskorb | SAJED');
  await expect(page.locator('head meta[name=description]')).toHaveAttribute('content', 'Geflochtener Korb für Kleinigkeiten im Regal.');
  const canonical = page.locator('head link[rel=canonical]');
  await expect(canonical).toHaveCount(1);
  const canonicalUrl = new URL((await canonical.getAttribute('href'))!, page.url());
  expect(canonicalUrl.pathname + canonicalUrl.search).toBe(basket);
  if (process.env.SAJED_SITE_URL) expect(canonicalUrl.origin).toBe(new URL(process.env.SAJED_SITE_URL).origin);

  const product = page.getByRole('article', { name: 'Aufbewahrungskorb' });
  await expect(product.getByRole('heading', { level: 1 })).toHaveText('Aufbewahrungskorb');
  await expect(product.getByText('Ab 15,90\u00a0€', { exact: true })).toBeVisible();
  await expect(product.getByText(availability.lowStock, { exact: true })).toBeVisible();
  await expect(product.getByRole('region', { name: 'Beschreibung' })).toContainText('Das geflochtene Baumwollseil');
  await expect(product.getByRole('region', { name: 'Produktdetails' })).toContainText('Baumwolle');
  await expect(product.getByText('Artikelnummer')).toHaveCount(0);

  const breadcrumbs = page.getByRole('navigation', { name: catalogue.breadcrumb });
  await expect(breadcrumbs.getByRole('link')).toHaveText(['Startseite', 'Produkte', categories[0]]);
  await expect(breadcrumbs.getByRole('link', { name: 'Startseite' })).toHaveAttribute('href', '/');
  await expect(breadcrumbs.getByRole('link', { name: 'Produkte' })).toHaveAttribute('href', '/produkte');
  await expect(breadcrumbs.getByRole('link', { name: 'Haushalt & Wohnen' })).toHaveAttribute('href', '/kategorien/haushalt-wohnen');
  await expect(breadcrumbs.locator('[aria-current=page]')).toHaveText('Aufbewahrungskorb');
  await page.reload();
  await expect(product.getByRole('heading', { level: 1 })).toBeVisible();
  await breadcrumbs.getByRole('link', { name: 'Haushalt & Wohnen' }).click();
  await expect(page).toHaveURL('/kategorien/haushalt-wohnen');
});

test('opens product links from home, catalogue and category cards', async ({ page }) => {
  const entries = [
    ['/', soldOut.name, `/produkte/${soldOut.slug}`],
    ['/produkte', soldOut.name, `/produkte/${soldOut.slug}`],
    ['/kategorien/haushalt-wohnen', 'Aufbewahrungskorb', basket],
  ] as const;
  for (const [listing, name, detail] of entries) {
    await page.goto(listing);
    await page.getByRole('main').getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(detail);
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  }
});

test('returns a localized HTTP 404 for unknown and noncanonical slugs', async ({ page, request }) => {
  for (const slug of ['nicht-im-sortiment', 'BAMBUS-ORGANIZER']) {
    const response = await request.get(`/produkte/${slug}`);
    expect(response.status()).toBe(404);
    expect(await response.text()).toContain('<h1>Produkt nicht gefunden</h1>');
  }
  const head = await request.head('/produkte/nicht-im-sortiment');
  expect(head.status()).toBe(404);
  await page.goto('/produkte/nicht-im-sortiment');
  await expect(page.getByRole('heading', { level: 1, name: 'Produkt nicht gefunden' })).toBeVisible();
  await expect(page.locator('meta[name=robots]').first()).toHaveAttribute('content', /noindex/);
  await page.getByRole('link', { name: 'Alle Produkte ansehen', exact: true }).click();
  await expect(page).toHaveURL('/produkte');
});

test('shows a single image and SKU, or a fallback with sold-out availability', async ({ page }) => {
  await page.goto(organizer);
  const images = page.getByRole('region', { name: 'Produktbilder' });
  const image = images.getByRole('img', { name: organizerAlt });
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(images.getByRole('radio')).toHaveCount(0);
  await expect(page.getByText('18,90\u00a0€', { exact: true })).toBeVisible();
  await expect(page.getByText(availability.inStock, { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Produktdetails' })).toContainText('SAJ-0201');

  await page.goto(`/produkte/${soldOut.slug}`);
  await expect(images.getByText(products.imagePlaceholder)).toBeVisible();
  await expect(images.locator('img')).toHaveCount(0);
  await expect(images.getByRole('radio')).toHaveCount(0);
  await expect(page.getByText(soldOut.price, { exact: true })).toBeVisible();
  await expect(page.getByText(availability.outOfStock, { exact: true })).toBeVisible();
});

test('switches gallery images with native keyboard controls and retains focus', async ({ page }) => {
  await page.goto(basket);
  const gallery = page.getByRole('region', { name: 'Produktbilder' });
  const front = gallery.getByRole('radio', { name: basketMain });
  const detail = gallery.getByRole('radio', { name: basketDetail });
  const mainImage = gallery.getByRole('img', { name: basketMain });
  const detailImage = gallery.getByRole('img', { name: basketDetail });
  await expect(front).toBeChecked();
  await expect(mainImage).toBeVisible();
  const stageSize = (image: typeof mainImage) => image.evaluate((element) => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
  const initialSize = await stageSize(mainImage);
  await front.press('ArrowRight');
  await expect(detail).toBeChecked();
  await expect(detail).toBeFocused();
  await expect(mainImage).toBeHidden();
  await expect(detailImage).toBeVisible();
  await expect.poll(() => detailImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  expect(await stageSize(detailImage)).toEqual(initialSize);
  await detail.press('ArrowLeft');
  await expect(front).toBeChecked();
  await expect(front).toBeFocused();
  await expect(mainImage).toBeVisible();
});

test('has stacked phone and tablet layouts and a two-column desktop layout', async ({ page }) => {
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(basket);
    const gallery = page.getByRole('region', { name: 'Produktbilder' });
    const heading = page.getByRole('heading', { name: 'Aufbewahrungskorb', level: 1 });
    const image = (await gallery.boundingBox())!;
    const info = (await heading.boundingBox())!;
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width >= 1024) {
      expect(image.x + image.width).toBeLessThan(info.x);
      expect(info.y).toBeLessThan(image.y + 100);
    } else {
      expect(info.y).toBeGreaterThan(image.y + image.height);
    }
    for (const thumb of await gallery.locator('label').all()) {
      const target = (await thumb.boundingBox())!;
      expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);
    }
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('renders product content and keeps thumbnails and breadcrumbs usable', async ({ page }) => {
    const response = await page.goto(basket);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Aufbewahrungskorb' })).toBeVisible();
    await expect(page.getByText('Ab 15,90\u00a0€', { exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Beschreibung' })).toBeVisible();
    const gallery = page.getByRole('region', { name: 'Produktbilder' });
    await expect(gallery.getByRole('img', { name: basketMain })).toBeVisible();
    await gallery.locator('label').filter({ hasText: basketDetail }).click();
    await expect(gallery.getByRole('img', { name: basketDetail })).toBeVisible();
    await page.getByRole('navigation', { name: catalogue.breadcrumb }).getByRole('link', { name: 'Produkte', exact: true }).click();
    await expect(page).toHaveURL('/produkte');
    const missing = await page.goto('/produkte/nicht-im-sortiment');
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1, name: 'Produkt nicht gefunden' })).toBeVisible();
  });
});
