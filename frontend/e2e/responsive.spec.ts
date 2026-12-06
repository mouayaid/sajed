import { expect, test, type Locator, type Page } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { catalogue, filters, header, hero, menu, sections, footer } = storefrontText;
const viewports = [
  [320, 568], [360, 800], [375, 667], [390, 844], [414, 896],
  [768, 1024], [820, 1180], [1024, 768], [1280, 800], [1440, 900], [1920, 1080],
] as const;

test('keeps the gallery selection visible after keyboard focus leaves in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/produkte/aufbewahrungskorb');

  const gallery = page.getByRole('region', { name: 'Produktbilder' });
  const first = gallery.getByRole('radio').first();
  const second = gallery.getByRole('radio').nth(1);
  const thumbnails = gallery.locator('label');
  await expect(first).toBeChecked();
  await expect(thumbnails.first()).toHaveCSS('border-top-style', 'double');

  await first.press('ArrowRight');
  await expect(second).toBeChecked();
  await expect(second).toBeFocused();
  await expect(thumbnails.nth(1)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('navigation', { name: catalogue.breadcrumb }).getByRole('link').last()).toBeFocused();

  await expect(thumbnails.nth(1)).toHaveCSS('outline-style', 'none');
  await expect(thumbnails.first()).toHaveCSS('border-top-style', 'solid');
  await expect(thumbnails.nth(1)).toHaveCSS('border-top-style', 'double');
  await expect(thumbnails.nth(1)).toHaveCSS('border-top-width', '4px');
});

async function firstRowColumns(items: Locator) {
  return items.evaluateAll((elements) => {
    const positions = elements.map((element) => element.getBoundingClientRect().top);
    return positions.filter((top) => Math.abs(top - positions[0]) < 1).length;
  });
}

async function checkFilterLayout(page: Page, width: number) {
  const results = page.getByRole('region', { name: filters.results, exact: true });
  const sidebar = page.getByRole('complementary', { name: filters.filter });
  const trigger = results.getByRole('button', { name: filters.filter, exact: true });
  const sort = results.getByRole('combobox', { name: filters.sort });
  await expect(sort).toBeVisible();
  expect((await sort.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (width >= 1024) {
    await expect(sidebar).toBeVisible();
    await expect(trigger).toBeHidden();
    return;
  }

  await expect(sidebar).toBeHidden();
  expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: filters.filter, exact: true });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('textbox', { name: filters.min })).toBeVisible();
  const bounds = (await drawer.boundingBox())!;
  expect(bounds.width).toBeLessThanOrEqual(width);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
  await drawer.getByRole('button', { name: filters.close }).click();
  await expect(drawer).toBeHidden();
}

test.use({ reducedMotion: 'reduce' });

for (const [width, height] of viewports) {
  test(`lays out the storefront at ${width} × ${height} CSS pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const desktop = width >= 1024;
    const banner = page.getByRole('banner');
    const wordmark = banner.getByRole('link', { name: header.wordmark });
    const search = banner.getByRole('searchbox', { name: storefrontText.search.name });
    const navigation = banner.getByRole('navigation', { name: header.navigation });
    const trigger = banner.getByRole('button', { name: menu.open });
    const main = page.getByRole('main');
    const heroRegion = main.getByRole('region', { name: hero.heading });
    const categoryCards = main.getByRole('region', { name: sections.categories }).getByRole('article');
    const info = page.getByRole('contentinfo');

    await expect(wordmark).toBeVisible();
    await expect(search).toBeVisible();
    if (desktop) {
      await expect(navigation).toBeVisible();
      await expect(trigger).toBeHidden();
    } else {
      await expect(navigation).toBeHidden();
      await expect(trigger).toBeVisible();
    }

    const logoBox = (await wordmark.boundingBox())!;
    const searchBox = (await search.boundingBox())!;
    if (desktop) {
      expect(searchBox.x).toBeGreaterThan(logoBox.x + logoBox.width);
    } else {
      expect(searchBox.y).toBeGreaterThanOrEqual(logoBox.y + logoBox.height);
    }
    expect(searchBox.height).toBeGreaterThanOrEqual(44);
    const heroHeading = heroRegion.getByRole('heading', { level: 1 });
    await expect(heroHeading).toBeVisible();
    const heroLinks = await heroRegion.getByRole('link').all();
    expect(heroLinks).toHaveLength(2);
    for (const link of heroLinks) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const heroTextBox = (await heroHeading.boundingBox())!;
    const heroVisualBox = (await heroRegion.locator('.storefront-hero-visual').boundingBox())!;
    if (desktop) {
      expect(heroVisualBox.x).toBeGreaterThan(heroTextBox.x + heroTextBox.width);
    } else {
      expect(heroVisualBox.y).toBeGreaterThan(heroTextBox.y + heroTextBox.height);
    }

    await expect(categoryCards).toHaveCount(6);
    expect(await firstRowColumns(categoryCards)).toBe(width >= 1280 ? 6 : width >= 768 ? 3 : 2);
    for (const section of [sections.newArrivals, sections.featuredProducts]) {
      const cards = main.getByRole('region', { name: section }).getByRole('article');
      await expect(cards).toHaveCount(4);
      expect(await firstRowColumns(cards)).toBe(desktop ? 4 : width >= 360 ? 2 : 1);
    }

    const groups = info.getByRole('navigation');
    await expect(groups).toHaveCount(3);
    expect(await firstRowColumns(groups)).toBe(desktop ? 3 : width >= 640 ? 1 : 2);
    await expect(info.getByRole('list', { name: footer.marketLabel })).toBeVisible();

    // Inspect the shared containers and visible text boxes, including wrapped text.
    const layout = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
      containers: [...document.querySelectorAll('.content-shell')].map((element) => {
        const { left, right, width } = element.getBoundingClientRect();
        return { left, right, width };
      }),
      clippedText: [...document.querySelectorAll<HTMLElement>('h1, h2, h3, main article p, main article button, footer li')]
        .filter((element) => element.clientWidth && element.scrollWidth > element.clientWidth + 2)
        .map((element) => element.textContent),
    }));
    expect(layout.content).toBeLessThanOrEqual(layout.viewport + 1);
    expect(layout.clippedText).toEqual([]);
    expect(layout.containers.length).toBeGreaterThan(0);
    for (const container of layout.containers) {
      expect(container.left).toBeGreaterThanOrEqual(-1);
      expect(container.right).toBeLessThanOrEqual(layout.viewport + 1);
      expect(container.width).toBeLessThanOrEqual(1440);
    }
    expect(layout.containers.some((container) => Math.abs(container.width - Math.min(layout.viewport, 1440)) < 1)).toBe(true);

    if (desktop) return;

    const triggerBox = (await trigger.boundingBox())!;
    expect(Math.min(triggerBox.width, triggerBox.height)).toBeGreaterThanOrEqual(44);
    await trigger.click();
    const drawer = page.getByRole('dialog', { name: menu.title });
    await expect(drawer).toBeVisible();
    const close = drawer.getByRole('button', { name: menu.close });
    const closeBox = (await close.boundingBox())!;
    expect(Math.min(closeBox.width, closeBox.height)).toBeGreaterThanOrEqual(44);
    const transitionDuration = await drawer.evaluate((element) => getComputedStyle(element).transitionDuration);
    expect(Number.parseFloat(transitionDuration)).toBeLessThan(0.001);
    const drawerBox = (await drawer.boundingBox())!;
    expect(Math.abs(drawerBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(drawerBox.width - Math.min(340, width * 0.9))).toBeLessThanOrEqual(1);
    expect(Math.abs(drawerBox.height - height)).toBeLessThanOrEqual(1);
  });
}

test('closes the drawer when crossing from 1023 to 1024 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 768 });
  await page.goto('/');
  const trigger = page.getByRole('button', { name: menu.open });
  const navigation = page.getByRole('navigation', { name: header.navigation });
  const drawer = page.getByRole('dialog', { name: menu.title });

  await expect(trigger).toBeVisible();
  await expect(navigation).toBeHidden();
  await trigger.click();
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeHidden();
  await expect(navigation).toBeVisible();
  await page.setViewportSize({ width: 1023, height: 768 });
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

for (const [width, height] of viewports.filter(([width]) => width !== 360 && width !== 414)) {
  test(`lays out the catalogue at ${width} × ${height} CSS pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/produkte');
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const main = page.getByRole('main');
    const cards = main.getByRole('article');
    const pagination = main.getByRole('navigation', { name: catalogue.pagination });
    const desktop = width >= 1024;
    await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(cards).toHaveCount(12);
    expect(await firstRowColumns(cards)).toBe(width >= 1280 ? 4 : width >= 768 ? 3 : width >= 360 ? 2 : 1);

    const navigation = page.getByRole('navigation', { name: header.navigation });
    const drawer = page.getByRole('button', { name: menu.open });
    if (desktop) {
      await expect(navigation.getByRole('link', { name: menu.products })).toHaveAttribute('aria-current', 'page');
      await expect(drawer).toBeHidden();
    } else {
      await expect(navigation).toBeHidden();
      await expect(drawer).toBeVisible();
    }
    await expect(page.getByRole('contentinfo').getByRole('link', { name: menu.products })).toBeVisible();

    for (const link of await pagination.getByRole('link').all()) {
      const box = (await link.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }

    const layout = await main.evaluate((element) => {
      const viewport = document.documentElement.clientWidth;
      const content = document.documentElement.scrollWidth;
      const wrapperWidth = element.querySelector('.content-shell')!.getBoundingClientRect().width;
      const clipped = [...element.querySelectorAll<HTMLElement>('h1, h2, p, a, button')]
        .filter((item) => item.clientWidth && item.scrollWidth > item.clientWidth + 2)
        .map((item) => item.textContent);
      const cardHeights = [...element.querySelectorAll('article')].map((item) => {
        const { top, bottom } = item.getBoundingClientRect();
        return { top, bottom };
      });
      return { viewport, content, wrapperWidth, clipped, cardHeights };
    });
    expect(layout.content).toBeLessThanOrEqual(layout.viewport + 1);
    expect(layout.wrapperWidth).toBeCloseTo(Math.min(layout.viewport, 1440), 0);
    expect(layout.clipped).toEqual([]);
    for (const card of layout.cardHeights) {
      const row = layout.cardHeights.filter(({ top }) => Math.abs(top - card.top) < 1);
      expect(Math.max(...row.map(({ bottom }) => bottom)) - Math.min(...row.map(({ bottom }) => bottom))).toBeLessThan(1);
    }
    await checkFilterLayout(page, width);
  });
}

test('uses the skip link and reaches pagination in keyboard order with visible focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/produkte');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: storefrontText.skipLink });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');

  const main = page.getByRole('main');
  const breadcrumb = main.getByRole('navigation', { name: catalogue.breadcrumb });
  const pagination = main.getByRole('navigation', { name: catalogue.pagination });
  await expect(main).toBeFocused();
  await expect(pagination).toBeVisible();

  const next = pagination.getByRole('link', { name: catalogue.next });
  const productLinks = main.getByRole('article').getByRole('link');
  await expect(productLinks).toHaveCount(12);
  for (const link of [
    breadcrumb.getByRole('link', { name: header.home }),
    main.getByRole('button', { name: filters.filter, exact: true }),
    main.getByRole('combobox', { name: filters.sort }),
    ...await productLinks.all(),
    pagination.getByRole('link', { name: catalogue.secondPage }),
    next,
  ]) {
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
  }
  expect(await next.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none');
  expect(await next.evaluate((element) => Number.parseFloat(getComputedStyle(element).transitionDuration))).toBeLessThan(0.001);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/produkte?page=2');
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(catalogue.secondPage);
});

for (const [width, height] of viewports.filter(([width]) => width !== 360 && width !== 414)) {
  test(`lays out category navigation and listings at ${width} × ${height} CSS pixels`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const category = storefrontText.categoryBrowsing;
    const routes = [
      { path: '/kategorien', count: category.roots.length, columns: width >= 1280 ? 6 : width >= 768 ? 3 : 2 },
      { path: '/kategorien/haushalt-wohnen', count: category.roots[0].count, columns: width >= 1280 ? 4 : width >= 768 ? 3 : width >= 360 ? 2 : 1 },
    ];

    for (const { path, count, columns } of routes) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const main = page.getByRole('main');
      const cards = main.getByRole('article');
      await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(cards).toHaveCount(count);
      expect(await firstRowColumns(cards)).toBe(columns);
      const breadcrumb = main.getByRole('navigation', { name: catalogue.breadcrumb });
      await expect(breadcrumb).toBeVisible();
      for (const link of await breadcrumb.getByRole('link').all()) {
        const bounds = (await link.boundingBox())!;
        expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
      }
      const nav = page.getByRole('navigation', { name: header.navigation });
      const trigger = page.getByRole('button', { name: menu.open });
      if (width >= 1024) {
        await expect(nav.getByRole('link', { name: category.label })).toBeVisible();
        await expect(trigger).toBeHidden();
      } else {
        await expect(nav).toBeHidden();
        await expect(trigger).toBeVisible();
      }
      await expect(page.getByRole('contentinfo').getByRole('link', { name: category.label })).toBeVisible();
      const layout = await main.evaluate((element) => {
        const viewport = document.documentElement.clientWidth;
        const wrapper = element.querySelector('.content-shell')!.getBoundingClientRect();
        const clippedText = [...element.querySelectorAll<HTMLElement>('h1, h2, p, nav li, a, button')]
          .filter((item) => item.clientWidth && item.scrollWidth > item.clientWidth + 2)
          .map((item) => item.textContent);
        const cardBounds = [...element.querySelectorAll('article')].map((card) => {
          const { top, bottom, width, height } = card.getBoundingClientRect();
          return { top, bottom, width, height };
        });
        return { viewport, wrapperWidth: wrapper.width, documentWidth: document.documentElement.scrollWidth, clippedText, cardBounds };
      });
      expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewport + 1);
      expect(layout.wrapperWidth).toBeCloseTo(Math.min(layout.viewport, 1440), 0);
      expect(layout.clippedText).toEqual([]);
      for (const card of layout.cardBounds) {
        const row = layout.cardBounds.filter(({ top }) => Math.abs(top - card.top) < 1);
        expect(Math.max(...row.map(({ bottom }) => bottom)) - Math.min(...row.map(({ bottom }) => bottom))).toBeLessThan(1);
        expect(Math.min(card.width, card.height)).toBeGreaterThanOrEqual(44);
      }
      if (path !== '/kategorien') await checkFilterLayout(page, width);
    }
  });
}

test('reaches a category card from the skip link and opens it with the keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/kategorien');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: storefrontText.skipLink })).toBeFocused();
  await page.keyboard.press('Enter');
  const main = page.getByRole('main');
  await expect(main).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(main.getByRole('link', { name: header.home, exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  const card = main.getByRole('link', { name: storefrontText.categories[0], exact: true });
  await expect(card).toBeFocused();
  expect(await card.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/kategorien/haushalt-wohnen');
  await expect(main.getByRole('heading', { level: 1 })).toHaveText(storefrontText.categories[0]);
});

test('contains filter drawer focus and scroll, restores focus, and closes at the sidebar breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 880 });
  await page.goto('/produkte');
  const results = page.getByRole('region', { name: filters.results });
  const trigger = results.getByRole('button', { name: filters.filter, exact: true });
  const drawer = page.getByRole('dialog', { name: filters.filter, exact: true });
  const close = drawer.getByRole('button', { name: filters.close });
  const reset = drawer.getByRole('link', { name: filters.reset });
  const scrollIsLocked = () => page.evaluate(() => [document.documentElement, document.body].some((element) => {
    const style = getComputedStyle(element);
    return ['hidden', 'clip'].includes(style.overflowY) || style.position === 'fixed';
  }));
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();
  await expect.poll(scrollIsLocked).toBe(true);
  await page.keyboard.press('Shift+Tab');
  await expect(reset).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect.poll(scrollIsLocked).toBe(false);

  await trigger.click();
  await expect(drawer).toBeVisible();
  await page.mouse.click(5, 200);
  await expect(drawer).toBeHidden();
  await trigger.click();
  await expect(drawer).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 880 });
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('complementary', { name: filters.filter })).toBeVisible();
  await expect.poll(scrollIsLocked).toBe(false);
  await page.setViewportSize({ width: 820, height: 880 });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.press('Enter');
  await drawer.getByRole('checkbox', { name: filters.inStock }).press('Space');
  await drawer.getByRole('button', { name: filters.apply }).press('Enter');
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL('/produkte?inStock=true');
  await expect(results.getByRole('button', { name: /Filter.*1/ })).toBeFocused();
});

test('wraps applied filter chips within a narrow product or category listing', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [path, count] of [
    ['/produkte?category=haushalt-wohnen&minPrice=0&maxPrice=100&inStock=true', 4],
    ['/kategorien/geschenke?minPrice=0&maxPrice=100&inStock=true', 3],
  ] as const) {
    await page.goto(path);
    const chips = page.getByRole('list', { name: filters.chips }).getByRole('link');
    await expect(chips).toHaveCount(count);
    for (const chip of await chips.all()) {
      const bounds = (await chip.boundingBox())!;
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
