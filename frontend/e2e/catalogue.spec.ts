import { expect, test, type Page } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { catalogue, header, menu, footer, products, availability } = storefrontText;
const path = '/produkte';
const pageSize = 12;

function catalogueControls(page: Page) {
  const main = page.getByRole('main');
  return {
    main,
    cards: main.getByRole('article'),
    headings: main.getByRole('article').getByRole('heading', { level: 2 }),
    pagination: main.getByRole('navigation', { name: catalogue.pagination }),
  };
}

test('renders the German catalogue and links back to the homepage from its breadcrumb', async ({ page }) => {
  const response = await page.goto(path);
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(catalogue.firstTitle);
  await expect(page.locator('html')).toHaveAttribute('lang', storefrontText.language);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', catalogue.metaDescription);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(catalogue.heading);

  const { main, cards, headings } = catalogueControls(page);
  await expect(main.getByText(catalogue.description, { exact: true })).toBeVisible();
  await expect(main.getByText(catalogue.total, { exact: true })).toBeVisible();
  await expect(cards).toHaveCount(pageSize);
  await expect(headings.first()).toHaveText(products.newArrivals[0].name);

  const breadcrumb = main.getByRole('navigation', { name: catalogue.breadcrumb });
  await expect(breadcrumb).toBeVisible();
  await expect(breadcrumb.getByText(catalogue.breadcrumbCurrent, { exact: true })).toHaveAttribute('aria-current', 'page');
  const home = breadcrumb.getByRole('link', { name: header.home, exact: true });
  await expect(home).toHaveAttribute('href', '/');
  await home.click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(storefrontText.hero.heading);
});

test('paginates without overlap and supports browser history and page boundaries', async ({ page }) => {
  await page.goto(path);
  const { main, headings, pagination } = catalogueControls(page);
  await expect(headings).toHaveCount(pageSize);
  const firstPage = await headings.allTextContents();

  await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.firstPage);
  await expect(pagination.getByRole('link', { name: catalogue.previous })).toHaveCount(0);
  await expect(pagination.getByRole('link', { name: catalogue.secondPage })).toHaveAttribute('href', `${path}?page=2`);
  const next = pagination.getByRole('link', { name: catalogue.next });
  await expect(next).toHaveAttribute('href', `${path}?page=2`);
  await next.click();
  await expect(page).toHaveURL(`${path}?page=2`);
  await expect(page).toHaveTitle(catalogue.secondTitle);
  await expect(main.getByText(catalogue.total, { exact: true })).toBeVisible();
  await expect(headings).toHaveCount(pageSize);
  await expect(headings.first()).toHaveText(catalogue.firstProductOnSecondPage);
  await expect(headings.last()).toHaveText(catalogue.lastProductOnSecondPage);
  expect(new Set([...firstPage, ...await headings.allTextContents()]).size).toBe(pageSize * 2);
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.secondPage);
  await expect(pagination.getByRole('link', { name: catalogue.next })).toHaveCount(0);
  await expect(pagination.getByRole('link', { name: catalogue.firstPage })).toHaveAttribute('href', path);

  const previous = pagination.getByRole('link', { name: catalogue.previous });
  await expect(previous).toHaveAttribute('href', path);
  await previous.click();
  await expect(page).toHaveURL(path);
  await expect(headings.first()).toHaveText(firstPage[0]);
  await page.goBack();
  await expect(page).toHaveURL(`${path}?page=2`);
  await expect(headings.first()).toHaveText(catalogue.firstProductOnSecondPage);
  await page.goForward();
  await expect(page).toHaveURL(path);
  await expect(headings.first()).toHaveText(firstPage[0]);
});

test('normalizes invalid page queries and preserves other query values', async ({ page }) => {
  const { headings, pagination } = catalogueControls(page);

  for (const value of ['', '-1', '0', '2.5', '2&page=1', 'abc', '1', '3', '9007199254740992']) {
    await page.goto(`${path}?page=${value}`);
    await expect(page).toHaveURL(path);
    await expect(headings.first()).toHaveText(products.newArrivals[0].name);
  }

  await page.goto(`${path}?page=3&tag=a&tag=b&sort=newest`);
  await expect(page).toHaveURL(`${path}?tag=a&tag=b`);
  const second = pagination.getByRole('link', { name: catalogue.secondPage });
  await expect(second).toHaveAttribute('href', `${path}?tag=a&tag=b&page=2`);
  await second.click();
  await expect(page).toHaveURL(`${path}?tag=a&tag=b&page=2`);
  await expect(headings.first()).toHaveText(catalogue.firstProductOnSecondPage);
});

test('opens the catalogue from desktop and footer navigation and marks the current page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const navigation = page.getByRole('banner').getByRole('navigation', { name: header.navigation });
  const productLink = navigation.getByRole('link', { name: menu.products, exact: true });
  await expect(productLink).not.toHaveAttribute('aria-current', 'page');
  await productLink.click();
  await expect(page).toHaveURL(path);
  await expect(productLink).toHaveAttribute('aria-current', 'page');
  await expect(navigation.getByRole('link', { name: header.home, exact: true })).not.toHaveAttribute('aria-current', 'page');

  const discover = page.getByRole('contentinfo').getByRole('navigation', { name: footer.discover });
  const footerProducts = discover.getByRole('link', { name: menu.products, exact: true });
  await expect(footerProducts).toHaveAttribute('aria-current', 'page');
  const breadcrumb = page.getByRole('navigation', { name: catalogue.breadcrumb });
  await breadcrumb.getByRole('link', { name: header.home, exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(discover.getByRole('link', { name: header.home, exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(footerProducts).not.toHaveAttribute('aria-current', 'page');
  await footerProducts.click();
  await expect(page).toHaveURL(path);
  await expect(footerProducts).toHaveAttribute('aria-current', 'page');
});

test('opens the catalogue from the mobile drawer and closes the menu after navigation', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 820, height: 900 });
  await page.goto('/');

  const trigger = page.getByRole('button', { name: menu.open });
  const drawer = page.getByRole('dialog', { name: menu.title });
  const productLink = drawer.getByRole('link', { name: menu.products, exact: true });
  await trigger.click();
  await expect(productLink).toHaveAttribute('href', path);
  await productLink.click();
  await expect(page).toHaveURL(path);
  await expect(drawer).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.click();
  await expect(productLink).toHaveAttribute('aria-current', 'page');
  await expect(drawer.getByRole('link', { name: header.home, exact: true })).not.toHaveAttribute('aria-current', 'page');
  await productLink.click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(path);
});

test('shows variant prices, stock and image placeholders without unexpected browser errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(message.text()))) {
      errors.push(message.text());
    }
  });

  await page.goto(path);
  const { cards, pagination } = catalogueControls(page);
  for (const { name, slug, price, stock, action } of products.newArrivals) {
    const card = cards.filter({ has: page.getByRole('heading', { name, exact: true }) });
    await expect(card.getByText(price, { exact: true })).toBeVisible();
    await expect(card.getByText(availability[stock], { exact: true })).toBeVisible();
    await expect(card.getByText(products.imagePlaceholder, { exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: products.actions[action], exact: true })).toBeDisabled();
    await expect(card.getByRole('link')).toHaveCount(1);
    await expect(card.getByRole('link', { name, exact: true })).toHaveAttribute('href', `/produkte/${slug}`);
  }

  await pagination.getByRole('link', { name: catalogue.next }).click();
  const mug = cards.filter({ has: page.getByRole('heading', { name: catalogue.lastProductOnSecondPage, exact: true }) });
  await expect(mug.getByText(catalogue.keramikTassePrice, { exact: true })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(errors).toEqual([]);
});
