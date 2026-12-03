import { expect, test, type Locator } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { header, hero, menu, sections, footer } = storefrontText;
const viewports = [
  [320, 568], [360, 800], [375, 667], [390, 844], [414, 896],
  [768, 1024], [820, 1180], [1024, 768], [1280, 800], [1440, 900], [1920, 1080],
] as const;

async function firstRowColumns(items: Locator) {
  return items.evaluateAll((elements) => {
    const positions = elements.map((element) => element.getBoundingClientRect().top);
    return positions.filter((top) => Math.abs(top - positions[0]) < 1).length;
  });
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
