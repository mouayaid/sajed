import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { availability, brandName, catalogue, categories, categoryBrowsing, header, menu, products, sections, footer } = storefrontText;
const overview = '/kategorien';
const household = `${overview}/${categoryBrowsing.roots[0].slug}`;
const gifts = `${overview}/${categoryBrowsing.roots[5].slug}`;

test('shows the German category overview and opens a card by its slug', async ({ page }) => {
  const response = await page.goto(overview);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(`${categoryBrowsing.title} | ${brandName}`);
  await expect(page.locator('html')).toHaveAttribute('lang', storefrontText.language);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', categoryBrowsing.description);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(categoryBrowsing.title);

  const main = page.getByRole('main');
  const breadcrumb = main.getByRole('navigation', { name: catalogue.breadcrumb });
  await expect(breadcrumb.getByRole('link', { name: header.home })).toHaveAttribute('href', '/');
  await expect(breadcrumb.getByText(categoryBrowsing.label, { exact: true })).toHaveAttribute('aria-current', 'page');
  const cards = main.getByRole('article');
  await expect(cards.getByRole('heading', { level: 2 })).toHaveText(categories);
  for (const [index, name] of categories.entries()) {
    const { slug, count } = categoryBrowsing.roots[index];
    const card = cards.filter({ has: page.getByRole('heading', { name, exact: true }) });
    await expect(card.getByRole('link', { name, exact: true })).toHaveAttribute('href', `${overview}/${slug}`);
    await expect(card.getByText(`${count} Produkte`, { exact: true })).toBeVisible();
    await expect(card.getByRole('button')).toHaveCount(0);
  }
  await expect(cards.first().getByText(categoryBrowsing.householdDescription)).toBeVisible();
  await main.getByRole('link', { name: categories[0], exact: true }).click();
  await expect(page).toHaveURL(household);
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(categories[0]);
});

test('browses from the homepage and shows only ordered products assigned to each category', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(message.text()))) errors.push(message.text());
  });

  await page.goto('/');
  await page.getByRole('region', { name: sections.categories }).getByRole('link', { name: categories[0], exact: true }).click();
  await expect(page).toHaveURL(household);
  await expect(page).toHaveTitle(`${categories[0]} | ${brandName}`);
  const description = page.locator('head meta[name="description"]');
  await expect.poll(() => description.evaluateAll((tags) => tags.map((tag) => tag.getAttribute('content'))))
    .toEqual([categoryBrowsing.householdDescription]);

  const main = page.getByRole('main');
  const headings = main.getByRole('article').getByRole('heading', { level: 2 });
  const breadcrumb = main.getByRole('navigation', { name: catalogue.breadcrumb });
  await expect(headings).toHaveText(categoryBrowsing.householdProducts);
  await expect(main.getByText(`${categoryBrowsing.roots[0].count} Produkte`, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(breadcrumb.getByText(categories[0], { exact: true })).toHaveAttribute('aria-current', 'page');
  await breadcrumb.getByRole('link', { name: categoryBrowsing.label, exact: true }).click();
  await expect(page).toHaveURL(overview);
  await main.getByRole('link', { name: categories[5], exact: true }).click();
  await expect(page).toHaveURL(gifts);
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(categories[5]);
  await expect(headings).toHaveText(categoryBrowsing.giftProducts);
  await expect(main.getByText(`${categoryBrowsing.roots[5].count} Produkte`, { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(main.getByRole('navigation', { name: catalogue.pagination })).toHaveCount(0);

  const soldOut = products.newArrivals[0];
  const card = main.getByRole('article').filter({ has: page.getByRole('heading', { name: soldOut.name, exact: true }) });
  await expect(card.getByText(soldOut.price, { exact: true })).toBeVisible();
  await expect(card.getByText(availability.outOfStock, { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: products.actions.unavailable })).toBeDisabled();
  await expect(card.getByRole('link')).toHaveCount(1);
  await expect(card.getByRole('link', { name: soldOut.name, exact: true })).toHaveAttribute('href', `/produkte/${soldOut.slug}`);

  await breadcrumb.getByRole('link', { name: header.home, exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(storefrontText.hero.heading);
  expect(errors).toEqual([]);
});

test('normalizes category page queries and shows the localized not-found page', async ({ page, request }) => {
  for (const value of ['1', '2', '0', '2.5', '1&page=2']) {
    await page.goto(`${gifts}?tag=a&tag=b&page=${value}`);
    await expect(page).toHaveURL(`${gifts}?tag=a&tag=b`);
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(6);
  }

  const missing = `${overview}/does-not-exist`;
  await page.goto(missing);
  await expect(page).toHaveURL(missing);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(categoryBrowsing.missingTitle);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  const crawlerResponse = await request.get(missing, { headers: { 'user-agent': 'facebookexternalhit/1.1' } });
  expect(crawlerResponse.status()).toBe(404);
  await page.getByRole('main').getByRole('link', { name: categoryBrowsing.backToCategories }).click();
  await expect(page).toHaveURL(overview);
});

test('marks the category page or section in desktop and footer navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const desktopLink = page.getByRole('navigation', { name: header.navigation }).getByRole('link', { name: categoryBrowsing.label, exact: true });
  const footerLink = page.getByRole('navigation', { name: footer.discover }).getByRole('link', { name: categoryBrowsing.label, exact: true });
  await desktopLink.click();
  await expect(page).toHaveURL(overview);
  await expect(desktopLink).toHaveAttribute('aria-current', 'page');
  await expect(footerLink).toHaveAttribute('aria-current', 'page');
  await page.getByRole('main').getByRole('link', { name: categories[5], exact: true }).click();
  await expect(page).toHaveURL(gifts);
  await expect(desktopLink).toHaveAttribute('aria-current', 'location');
  await expect(footerLink).toHaveAttribute('aria-current', 'location');
});

test('opens categories from the mobile drawer and closes it after navigation', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 820, height: 900 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: menu.open });
  const drawer = page.getByRole('dialog', { name: menu.title });
  const categoriesLink = drawer.getByRole('link', { name: categoryBrowsing.label, exact: true });
  await trigger.click();
  await categoriesLink.click();
  await expect(page).toHaveURL(overview);
  await expect(drawer).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('main').getByRole('link', { name: categories[0], exact: true }).click();
  await expect(page).toHaveURL(household);
  await trigger.click();
  await expect(categoriesLink).toHaveAttribute('aria-current', 'location');
  await categoriesLink.click();
  await expect(page).toHaveURL(overview);
  await expect(drawer).toBeHidden();
});
