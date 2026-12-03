import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { categories, sections, products, availability } = storefrontText;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('shows all six root categories without unavailable links', async ({ page }) => {
  const region = page.getByRole('region', { name: sections.categories });
  const headings = region.getByRole('heading', { level: 3 });

  await expect(headings).toHaveText(categories);
  await expect(region.getByRole('link')).toHaveCount(0);
});

test('shows the expected collections with no duplicate products', async ({ page }) => {
  const arrivals = page.getByRole('region', { name: sections.newArrivals }).getByRole('heading', { level: 3 });
  const featured = page.getByRole('region', { name: sections.featuredProducts }).getByRole('heading', { level: 3 });

  await expect(arrivals).toHaveText(products.newArrivals.map(({ name }) => name));
  await expect(featured).toHaveText(products.featured.map(({ name }) => name));
  const collections = arrivals.or(featured);
  for (const { name } of [...products.newArrivals, ...products.featured]) {
    await expect(collections.and(page.getByRole('heading', { name, exact: true }))).toHaveCount(1);
  }
});

test('shows German EUR prices, inventory, image placeholders, and disabled shopping actions', async ({ page }) => {
  const cards = page.getByRole('main').getByRole('article');

  for (const { name, price, stock, action } of [...products.newArrivals, ...products.featured]) {
    const card = cards.filter({ has: page.getByRole('heading', { name, exact: true, level: 3 }) });
    const priceLabel = card.getByText(price, { exact: true });
    await expect(priceLabel).toBeVisible();
    expect(await priceLabel.textContent()).toBe(price);
    await expect(card.getByText(availability[stock], { exact: true })).toBeVisible();
    await expect(card.getByText(products.imagePlaceholder, { exact: true })).toBeVisible();
    await expect(card.getByRole('img')).toHaveCount(0);
    await expect(card.locator('img')).toHaveCount(0);
    await expect(card.getByRole('button', { name: products.actions[action], exact: true })).toBeDisabled();
  }
});
