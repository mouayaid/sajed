import { expect, test, type Page } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { filters, catalogue, categories, categoryBrowsing, availability } = storefrontText;
const products = '/produkte';
const gifts = '/kategorien/geschenke';
const combinedCategories = 'category=haushalt-wohnen&category=reise-freizeit';
const desktop = { tag: '@desktop-filters' };

function controls(page: Page) {
  const results = page.getByRole('region', { name: filters.results, exact: true });
  return {
    results,
    headings: results.getByRole('article').getByRole('heading', { level: 2 }),
    count: results.getByRole('status'),
    sort: results.getByRole('combobox', { name: filters.sort }),
    sidebar: page.getByRole('complementary', { name: filters.filter }).getByRole('form', { name: filters.form }),
    chips: results.getByRole('list', { name: filters.chips }),
    pagination: results.getByRole('navigation', { name: catalogue.pagination }),
  };
}

async function openDesktop(page: Page, path = products) {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto(path);
  return controls(page);
}

test('combines desktop category, price and stock filters and removes individual chips', desktop, async ({ page }) => {
  const { sidebar, count, chips, headings, results } = await openDesktop(page);
  await expect(sidebar).toBeVisible();
  await expect(sidebar.getByRole('group', { name: filters.categories }).getByRole('checkbox')).toHaveCount(6);
  await expect(sidebar.getByRole('textbox', { name: filters.min })).toHaveAttribute('inputmode', 'decimal');
  await sidebar.getByRole('checkbox', { name: categories[0], exact: true }).check();
  await sidebar.getByRole('button', { name: filters.apply }).click();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen`);
  await expect(headings).toHaveText(categoryBrowsing.householdProducts);

  await sidebar.getByRole('checkbox', { name: categories[5], exact: true }).check();
  await sidebar.getByRole('button', { name: filters.apply }).click();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen&category=geschenke`);
  await expect(count).toHaveText('11 Produkte');
  await expect(results.getByText(availability.outOfStock, { exact: true }).first()).toBeVisible();

  await sidebar.getByRole('textbox', { name: filters.min }).fill('10,00');
  await sidebar.getByRole('textbox', { name: filters.max }).fill('20,00');
  await sidebar.getByRole('checkbox', { name: filters.inStock }).check();
  await sidebar.getByRole('button', { name: filters.apply }).click();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen&category=geschenke&minPrice=10&maxPrice=20&inStock=true`);
  await expect(count).toHaveText('6 Produkte');
  await expect(headings).toHaveText(filters.combinedProducts);
  await expect(results.getByText(availability.lowStock, { exact: true }).first()).toBeVisible();
  await expect(results.getByText(availability.outOfStock, { exact: true })).toHaveCount(0);
  await chips.getByRole('link', { name: `Filter entfernen: ${categories[5]}` }).click();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen&minPrice=10&maxPrice=20&inStock=true`);
  await expect(count).toHaveText('5 Produkte');
});

test('validates German price entries and resets an empty search while keeping sorting', desktop, async ({ page }) => {
  const { sidebar, count, results, sort, pagination } = await openDesktop(page, `${gifts}?sort=name-desc`);
  const min = sidebar.getByRole('textbox', { name: filters.min });
  const max = sidebar.getByRole('textbox', { name: filters.max });
  const apply = sidebar.getByRole('button', { name: filters.apply });
  await min.fill('nein');
  await apply.click();
  await expect(min).toHaveAttribute('aria-invalid', 'true');
  await expect(min).toBeFocused();
  await expect(sidebar.getByRole('alert')).toHaveText(filters.invalid);
  await expect(page).toHaveURL(`${gifts}?sort=name-desc`);

  await min.fill('20');
  await max.fill('10');
  await apply.click();
  await expect(max).toHaveAttribute('aria-invalid', 'true');
  await expect(sidebar.getByRole('alert')).toHaveText(filters.reversed);

  await min.fill('6,90');
  await max.fill('6,90');
  await apply.click();
  await expect(page).toHaveURL(`${gifts}?minPrice=6.9&maxPrice=6.9&sort=name-desc`);
  await expect(count).toHaveText('1 Produkt');
  await expect(results.getByText(availability.outOfStock, { exact: true })).toBeVisible();
  await sidebar.getByRole('checkbox', { name: filters.inStock }).check();
  await apply.click();
  await expect(count).toHaveText('0 Produkte');
  await expect(results.getByText(filters.empty, { exact: true })).toBeVisible();
  await expect(pagination).toHaveCount(0);
  await results.getByRole('link', { name: filters.reset, exact: true }).click();
  await expect(page).toHaveURL(`${gifts}?sort=name-desc`);
  await expect(sort).toHaveValue('name-desc');
  await expect(count).toHaveText('6 Produkte');
});

test('preserves shareable filters through pagination, reload and browser history', desktop, async ({ page }) => {
  const query = `${combinedCategories}&sort=price-asc`;
  const { sidebar, count, sort, headings, pagination } = await openDesktop(page, `${products}?${query}`);
  await expect(count).toHaveText('14 Produkte');
  await expect(headings.first()).toHaveText(filters.cheapest);
  await expect(sidebar.getByRole('checkbox', { name: categories[0], exact: true })).toBeChecked();
  await expect(sidebar.getByRole('checkbox', { name: categories[3], exact: true })).toBeChecked();
  const next = pagination.getByRole('link', { name: catalogue.next });
  await expect(next).toHaveAttribute('href', `${products}?${query}&page=2`);
  await next.click();
  await expect(page).toHaveURL(`${products}?${query}&page=2`);
  await expect(headings).toHaveText([storefrontText.products.newArrivals[1].name, filters.mostExpensiveTravel]);
  await page.reload();
  await expect(count).toHaveText('14 Produkte');
  await expect(sort).toHaveValue('price-asc');
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.secondPage);

  await sort.selectOption('price-desc');
  await expect(page).toHaveURL(`${products}?${combinedCategories}&sort=price-desc`);
  await expect(headings.first()).toHaveText(filters.mostExpensiveTravel);
  await page.goBack();
  await expect(page).toHaveURL(`${products}?${query}&page=2`);
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.secondPage);
  await page.goForward();
  await expect(page).toHaveURL(`${products}?${combinedCategories}&sort=price-desc`);
  await expect(headings.first()).toHaveText(filters.mostExpensiveTravel);
  await pagination.getByRole('link', { name: catalogue.next }).click();
  await sidebar.getByRole('checkbox', { name: categories[3], exact: true }).uncheck();
  await sidebar.getByRole('button', { name: filters.apply }).click();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen&sort=price-desc`);
  await expect(count).toHaveText('8 Produkte');
});

test('preserves the filter draft while a pending pagination response commits', desktop, async ({ page }) => {
  const initial = `${products}?${combinedCategories}&sort=price-desc`;
  const { sidebar, count, pagination } = await openDesktop(page, initial);
  const travel = sidebar.getByRole('checkbox', { name: categories[3], exact: true });
  const minimum = sidebar.getByRole('textbox', { name: filters.min });
  const maximum = sidebar.getByRole('textbox', { name: filters.max });
  const stock = sidebar.getByRole('checkbox', { name: filters.inStock });
  const requested = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  await page.route((url) => url.searchParams.get('page') === '2', async (route) => {
    requested.resolve();
    await resume.promise;
    await route.continue();
  });

  const paged = `${initial}&page=2`;
  try {
    await pagination.getByRole('link', { name: catalogue.next }).click();
    await requested.promise;
    await travel.uncheck();
    await minimum.fill('10,00');
    await stock.check();
    await maximum.fill('20,00');
    resume.resolve();

    await expect(page).toHaveURL(paged);
    await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.secondPage);
    await expect(maximum).toBeFocused();
    await expect(travel).not.toBeChecked();
    await expect(minimum).toHaveValue('10,00');
    await expect(maximum).toHaveValue('20,00');
    await expect(stock).toBeChecked();
  } finally {
    resume.resolve();
    await page.unrouteAll({ behavior: 'wait' });
  }

  const apply = sidebar.getByRole('button', { name: filters.apply });
  await apply.press('Enter');
  const applied = `${products}?category=haushalt-wohnen&minPrice=10&maxPrice=20&inStock=true&sort=price-desc`;
  await expect(page).toHaveURL(applied);
  await expect(count).toHaveText('5 Produkte');
  await expect(pagination).toHaveCount(0);
  await expect(minimum).toHaveValue('10');
  await expect(apply).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(paged);
  await expect(travel).toBeChecked();
  await expect(minimum).toHaveValue('');
  await expect(maximum).toHaveValue('');
  await expect(stock).not.toBeChecked();
  await expect(apply).toBeFocused();
  await page.goForward();
  await expect(page).toHaveURL(applied);
  await expect(travel).not.toBeChecked();
  await expect(minimum).toHaveValue('10');
  await expect(maximum).toHaveValue('20');
  await expect(stock).toBeChecked();
});

test('preserves filter drafts on sort-only navigation but syncs genuine applied changes', desktop, async ({ page }) => {
  const original = `${products}?tag=a&tag=b&minPrice=10`;
  const { sidebar, sort, chips } = await openDesktop(page, original);
  const minimum = sidebar.getByRole('textbox', { name: filters.min });
  const stock = sidebar.getByRole('checkbox', { name: filters.inStock });
  await minimum.fill('12,00');
  await stock.check();
  await sort.focus();
  await sort.selectOption('price-asc');
  await expect(page).toHaveURL(`${original}&sort=price-asc`);
  await expect(sort).toBeFocused();
  await expect(minimum).toHaveValue('12,00');
  await expect(stock).toBeChecked();
  await page.goBack();
  await expect(page).toHaveURL(original);
  await expect(sort).toHaveValue('newest');
  await expect(minimum).toHaveValue('12,00');
  await expect(stock).toBeChecked();

  await chips.getByRole('link', { name: /^Filter entfernen: Ab / }).press('Enter');
  await expect(page).toHaveURL(`${products}?tag=a&tag=b`);
  await expect(minimum).toHaveValue('');
  await expect(stock).not.toBeChecked();
  await expect(sort).toBeFocused();
});

test('keeps a committed Apply when an older pagination request finishes afterward', desktop, async ({ page }) => {
  const { sidebar, count, pagination } = await openDesktop(page, `${products}?${combinedCategories}`);
  const requested = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  await page.route((url) => url.searchParams.get('page') === '2', async (route) => {
    requested.resolve();
    await resume.promise;
    const response = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({ response });
  });
  const travel = sidebar.getByRole('checkbox', { name: categories[3], exact: true });
  const apply = sidebar.getByRole('button', { name: filters.apply });
  const applied = `${products}?category=haushalt-wohnen`;
  try {
    await pagination.getByRole('link', { name: catalogue.next }).click();
    await requested.promise;
    await travel.uncheck();
    await apply.press('Enter');
    await expect(page).toHaveURL(applied);
    await expect(count).toHaveText('8 Produkte');
  } finally {
    resume.resolve();
    await page.unrouteAll({ behavior: 'wait' });
  }
  await expect(page).toHaveURL(applied);
  await expect(travel).not.toBeChecked();
  await expect(apply).toBeFocused();
});

test('normalizes malformed URLs and keeps category listings scoped to the route', desktop, async ({ page }) => {
  const { sidebar, sort, count, headings } = await openDesktop(page,
    `${products}?tag=a&tag=b&category=unknown&category=geschenke&category=geschenke&minPrice=20&maxPrice=10&inStock=true&inStock=false&sort=popularity&page=99`);
  await expect(page).toHaveURL(`${products}?tag=a&tag=b&category=geschenke`);
  await expect(headings).toHaveText(categoryBrowsing.giftProducts);
  await expect(sort).toHaveValue('newest');

  await page.goto(`${gifts}?category=reise-freizeit&inStock=true&sort=price-desc`);
  await expect(page).toHaveURL(`${gifts}?inStock=true&sort=price-desc`);
  await expect(sidebar.getByRole('group', { name: filters.categories })).toHaveCount(0);
  await expect(sidebar.getByRole('checkbox', { name: filters.inStock })).toBeChecked();
  await expect(count).toHaveText('5 Produkte');
  await expect(headings).toHaveText(filters.giftsDescending);
});

test('keeps keyboard focus through sorting, desktop apply, and removal of the final chip', desktop, async ({ page }) => {
  const { sidebar, sort, chips, count } = await openDesktop(page);
  await sort.press('ArrowDown');
  await expect(page).toHaveURL(`${products}?sort=price-asc`);
  await expect(sort).toHaveValue('price-asc');
  await expect(sort).toBeFocused();

  const minimum = sidebar.getByRole('textbox', { name: filters.min });
  const stock = sidebar.getByRole('checkbox', { name: filters.inStock });
  const apply = sidebar.getByRole('button', { name: filters.apply });
  await minimum.fill('10,00');
  await stock.check();
  await apply.press('Enter');
  const applied = `${products}?minPrice=10&inStock=true&sort=price-asc`;
  await expect(page).toHaveURL(applied);
  await expect(minimum).toHaveValue('10');
  await expect(apply).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL(`${products}?sort=price-asc`);
  await expect(minimum).toHaveValue('');
  await expect(stock).not.toBeChecked();
  await page.goForward();
  await expect(page).toHaveURL(applied);
  await expect(minimum).toHaveValue('10');
  await expect(stock).toBeChecked();

  const minimumChip = chips.getByRole('link', { name: /^Filter entfernen: Ab / });
  const stockChip = chips.getByRole('link', { name: `Filter entfernen: ${filters.inStock}` });
  await minimumChip.press('Enter');
  await expect(page).toHaveURL(`${products}?inStock=true&sort=price-asc`);
  await expect(stockChip).toBeFocused();
  await stockChip.press('Enter');
  await expect(page).toHaveURL(`${products}?sort=price-asc`);
  await expect(chips).toHaveCount(0);
  await expect(count).toHaveText(catalogue.total);
  await expect(sort).toBeFocused();
});

test('restores focus when Back, Forward, or the empty-results reset removes the focused link', desktop, async ({ page }) => {
  const stockQuery = `${products}?inStock=true`;
  const { sidebar, sort, chips, results, count } = await openDesktop(page);
  const stock = sidebar.getByRole('checkbox', { name: filters.inStock });
  const stockChip = chips.getByRole('link', { name: `Filter entfernen: ${filters.inStock}` });
  const apply = sidebar.getByRole('button', { name: filters.apply });
  await stock.check();
  await apply.press('Enter');
  await expect(page).toHaveURL(stockQuery);
  await stockChip.focus();
  await page.goBack();
  await expect(chips).toHaveCount(0);
  await expect(sort).toBeFocused();

  await page.goForward();
  await stockChip.press('Enter');
  await expect(page).toHaveURL(products);
  await page.goBack();
  await stockChip.focus();
  await page.goForward();
  await expect(chips).toHaveCount(0);
  await expect(sort).toBeFocused();

  await page.goBack();
  await expect(stockChip).toBeVisible();
  const minimum = sidebar.getByRole('textbox', { name: filters.min });
  await minimum.focus();
  await page.goForward();
  await expect(chips).toHaveCount(0);
  await expect(minimum).toBeFocused();

  await minimum.fill('1000');
  await apply.press('Enter');
  await expect(count).toHaveText('0 Produkte');
  await results.getByRole('link', { name: filters.reset, exact: true }).press('Enter');
  await expect(count).toHaveText(catalogue.total);
  await expect(sort).toBeFocused();
});

test('restores the URL sort when applying filters supersedes a pending sort', desktop, async ({ page }) => {
  const { sidebar, sort, count } = await openDesktop(page);
  await sidebar.getByRole('checkbox', { name: filters.inStock }).check();
  const requested = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  await page.route(
    (url) => url.searchParams.get('sort') === 'price-asc' && !url.searchParams.has('inStock'),
    async (route) => {
      requested.resolve();
      await resume.promise;
      await route.continue();
    },
  );

  try {
    await sort.focus();
    await sort.selectOption('price-asc');
    await requested.promise;
    await sidebar.getByRole('button', { name: filters.apply }).press('Enter');
    await expect(page).toHaveURL(`${products}?inStock=true`);
    await expect(count).toHaveText('19 Produkte');
    await expect(sort).toHaveValue('newest');
  } finally {
    resume.resolve();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('preserves native form names during sort, apply, pagination and reset without exceptions', desktop, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const passthrough = 'requestSubmit=campaign&reset=analytics&submit=source&action=share&method=tag&elements=tile&tag=a&tag=b';
  const { sidebar, sort, headings, count, pagination } = await openDesktop(page, `${products}?${passthrough}`);
  await sort.focus();
  await sort.selectOption('price-asc');
  await expect(page).toHaveURL(`${products}?${passthrough}&sort=price-asc`);
  await expect(headings.first()).toHaveText(storefrontText.products.newArrivals[0].name);
  await sidebar.getByRole('textbox', { name: filters.min }).fill('1');
  await sidebar.getByRole('button', { name: filters.apply }).click();
  const applied = `${products}?${passthrough}&minPrice=1&sort=price-asc`;
  await expect(page).toHaveURL(applied);
  await expect(count).toHaveText(catalogue.total);
  const next = pagination.getByRole('link', { name: catalogue.next });
  await expect(next).toHaveAttribute('href', `${applied}&page=2`);
  await next.click();
  await expect(page).toHaveURL(`${applied}&page=2`);
  await sidebar.getByRole('link', { name: filters.reset }).click();
  await expect(page).toHaveURL(`${products}?${passthrough}&sort=price-asc`);
  await expect(sidebar.getByRole('textbox', { name: filters.min })).toHaveValue('');
  await expect(sort).toHaveValue('price-asc');
  expect(errors).toEqual([]);
});

test('normalizes oversized passthrough pairs and encoded bytes without dropping filters', desktop, async ({ page }) => {
  const key = 'k'.repeat(128);
  const value = 'v'.repeat(512);
  const tracking = Array.from({ length: 33 }, (_, index) => String(index));
  const query = new URLSearchParams([
    [key + 'k', 'too long'], [key, value + 'v'], [key, value],
    ...tracking.map((item) => ['tag', item]), ['category', 'geschenke'], ['sort', 'price-desc'],
  ]);
  const safe = new URLSearchParams([
    [key, value], ...tracking.slice(0, 31).map((item) => ['tag', item]),
    ['category', 'geschenke'], ['sort', 'price-desc'],
  ]);
  const { count, headings } = await openDesktop(page, `${products}?${query}`);
  await expect(page).toHaveURL(`${products}?${safe}`);
  await expect(count).toHaveText('6 Produkte');
  await expect(headings.first()).toHaveText(filters.giftsDescending[0]);

  const first = '\u00e4'.repeat(512);
  const exact = 'c'.repeat(504);
  const encoded = new URLSearchParams([
    ['x', first], ['x', value], ['x', value], ['x', exact], ['x', 'last'], ['inStock', 'true'],
  ]);
  await page.goto(`${products}?${encoded}`);
  const kept = new URLSearchParams([['x', first], ['x', value], ['x', exact], ['inStock', 'true']]);
  await expect(page).toHaveURL(`${products}?${kept}`);
  await expect(count).toHaveText('19 Produkte');
  await page.reload();
  await expect(page).toHaveURL(`${products}?${kept}`);
  await expect(count).toHaveText('19 Produkte');
});

test('reserves the Next.js cache key without reducing the tracking budget', desktop, async ({ page, request }) => {
  const tracking = new URLSearchParams(Array.from({ length: 32 }, (_, index) => ['tag', String(index)])).toString();
  const route = `${products}?${tracking}`;
  const document = await request.get(`${products}?%5Frsc=first&_rsc=second&${tracking}`, { maxRedirects: 0 });
  expect(document.status()).toBe(307);
  const documentUrl = new URL(document.headers().location, document.url());
  expect(documentUrl.pathname + documentUrl.search).toBe(route);
  expect((await request.get(documentUrl.href, { maxRedirects: 0 })).status()).toBe(200);

  const encodedBudget = new URLSearchParams([
    ['x', '\u00e4'.repeat(512)], ['x', 'b'.repeat(512)], ['x', 'c'.repeat(504)],
  ]).toString();
  expect(encodedBudget).toHaveLength(4096);
  const categoryDocument = await request.get(`${gifts}?_rsc=cache&${encodedBudget}`, { maxRedirects: 0 });
  expect(categoryDocument.status()).toBe(307);
  const categoryUrl = new URL(categoryDocument.headers().location, categoryDocument.url());
  expect(categoryUrl.pathname + categoryUrl.search).toBe(`${gifts}?${encodedBudget}`);
  expect((await request.get(categoryUrl.href, { maxRedirects: 0 })).status()).toBe(200);

  const headers = { rsc: '1', 'next-router-prefetch': '1', 'next-router-segment-prefetch': '/_tree' };
  const cacheRedirect = await request.get(route, { headers, maxRedirects: 0 });
  expect(cacheRedirect.status()).toBe(307);
  const cacheUrl = new URL(cacheRedirect.headers().location, cacheRedirect.url());
  const cacheKey = cacheUrl.searchParams.get('_rsc');
  expect(cacheKey).toBeTruthy();
  const prefetch = await request.get(cacheUrl.href, { headers, maxRedirects: 0 });
  expect(prefetch.status()).toBe(200);
  expect(prefetch.headers()['content-type']).toContain('text/x-component');

  const normalized = await request.get(`${route}&page=01&%5Frsc=${cacheKey}&_rsc=duplicate`, {
    headers, maxRedirects: 0,
  });
  expect(normalized.status()).toBe(307);
  const normalizedUrl = new URL(normalized.headers().location, normalized.url());
  expect(normalizedUrl.href).toBe(cacheUrl.href);
  expect((await request.get(normalizedUrl.href, { headers, maxRedirects: 0 })).status()).toBe(200);

  const { sort, count } = await openDesktop(page, route);
  await sort.selectOption('price-asc');
  await expect(page).toHaveURL(`${route}&sort=price-asc`);
  await expect(count).toHaveText(catalogue.total);
});

for (const [path, total] of [[products, catalogue.total], [gifts, '6 Produkte']] as const) {
  test(`rejects prototype-shaped query names and keeps navigation usable on ${path}`, desktop, async ({ page, request }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    const tags = Array.from({ length: 33 }, (_, index) => `tag=${index}`);
    const reserved = 'constructor=a&%63onstructor=b&__proto__=a&%5F_proto__=b&prototype=c&toString=d&valueOf=e&hasOwnProperty=f';
    const kept = tags.slice(0, 32).join('&');
    const atLimit = `${path}?${reserved}&${kept}`;
    const beyondLimit = `${path}?${reserved}&${tags.join('&')}`;
    const clean = `${path}?${kept}`;

    const first = await request.get(atLimit, { maxRedirects: 0 });
    expect(first.status()).toBe(307);
    const firstTarget = new URL(first.headers().location, first.url());
    expect(firstTarget.pathname + firstTarget.search).toBe(clean);
    const stable = await request.get(firstTarget.href, { maxRedirects: 0 });
    expect(stable.status()).toBe(200);
    expect(await stable.text()).toContain(total);

    for (const pairs of [32, 33]) {
      const repeated = Array.from({ length: pairs }, () => '%63onstructor=x').join('&');
      const response = await request.get(`${path}?${repeated}&tag=kept`, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      const target = new URL(response.headers().location, response.url());
      expect(target.pathname + target.search).toBe(`${path}?tag=kept`);
      expect((await request.get(target.href, { maxRedirects: 0 })).status()).toBe(200);
    }

    const normalizeBudget = await request.get(beyondLimit, { maxRedirects: 0 });
    expect(normalizeBudget.status()).toBe(307);
    expect(new URL(normalizeBudget.headers().location, normalizeBudget.url()).href).toBe(firstTarget.href);

    const { sidebar, sort, count, headings, pagination } = await openDesktop(page, beyondLimit);
    await expect(page).toHaveURL(clean);
    await expect(count).toHaveText(total);
    await expect(headings.first()).toBeVisible();

    await sort.selectOption('price-desc');
    await expect(page).toHaveURL(`${clean}&sort=price-desc`);
    if (path === products) {
      await pagination.getByRole('link', { name: catalogue.next }).click();
      await expect(page).toHaveURL(`${clean}&sort=price-desc&page=2`);
      await expect(headings.first()).toBeVisible();
    }
    const stock = sidebar.getByRole('checkbox', { name: filters.inStock });
    const priorUrl = page.url();
    await stock.check();
    await sidebar.getByRole('button', { name: filters.apply }).click();
    await expect(page).toHaveURL(`${clean}&inStock=true&sort=price-desc`);
    await expect(count).toHaveText(path === products ? '19 Produkte' : '5 Produkte');
    await page.goBack();
    await expect(page).toHaveURL(priorUrl);
    await expect(stock).not.toBeChecked();
    await page.goForward();
    await expect(stock).toBeChecked();
    await sidebar.getByRole('link', { name: filters.reset }).click();
    await expect(page).toHaveURL(`${clean}&sort=price-desc`);
    await expect(count).toHaveText(total);
    await sort.selectOption('newest');
    await expect(page).toHaveURL(clean);
    await page.reload();
    await expect(page).toHaveURL(clean);
    await expect(count).toHaveText(total);
    await expect(headings.first()).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('opens the mobile filter drawer, applies and resets filters without browser errors', async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(message.text()))) errors.push(message.text());
  });
  await page.goto(products);
  const { results, sidebar, sort, count } = controls(page);
  const trigger = results.getByRole('button', { name: /^Filter(?:\s|$)/ });
  const drawer = page.getByRole('dialog', { name: filters.filter, exact: true });
  await expect(sidebar).toBeHidden();
  await expect(sort).toBeVisible();
  await trigger.click();
  await expect(drawer).toHaveAttribute('aria-modal', 'true');
  await expect(drawer.getByRole('button', { name: filters.close })).toBeVisible();
  await drawer.getByRole('checkbox', { name: categories[0], exact: true }).check();
  await drawer.getByRole('checkbox', { name: categories[5], exact: true }).check();
  await drawer.getByRole('checkbox', { name: filters.inStock }).check();
  await drawer.getByRole('button', { name: filters.apply }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(`${products}?category=haushalt-wohnen&category=geschenke&inStock=true`);
  await expect(count).toHaveText('9 Produkte');
  await page.reload();
  await expect(count).toHaveText('9 Produkte');
  await expect(trigger).toHaveAccessibleName(/Filter.*3/);
  await trigger.click();
  await expect(drawer.getByRole('checkbox', { name: filters.inStock })).toBeChecked();
  await drawer.getByRole('link', { name: filters.reset }).click();
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(products);
  await expect(count).toHaveText(catalogue.total);
  expect(errors).toEqual([]);
});
