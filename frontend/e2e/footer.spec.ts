import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { footer: text, header, sections } = storefrontText;

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('shows footer branding, navigation groups, and German market information', async ({ page }) => {
  const footer = page.getByRole('contentinfo');

  await expect(footer).toBeVisible();
  await expect(footer.getByRole('link', { name: header.wordmark })).toHaveText(storefrontText.brandName);
  for (const name of [text.discover, text.service, text.legal]) {
    await expect(footer.getByRole('navigation', { name, exact: true })).toBeVisible();
  }
  await expect(footer.getByRole('navigation', { name: text.service }).getByRole('link', { name: 'Warenkorb' })).toHaveAttribute('href', '/warenkorb');
  await expect(footer.getByRole('navigation', { name: text.service }).getByRole('link', { name: header.account })).toHaveAttribute('href', '/konto');
  await expect(footer.getByRole('list', { name: text.marketLabel }).getByRole('listitem')).toHaveText(text.market);
});

test('returns to the homepage from the footer brand and discovery navigation', async ({ page }) => {
  const footer = page.getByRole('contentinfo');
  const discover = footer.getByRole('navigation', { name: text.discover });

  for (const home of [
    footer.getByRole('link', { name: header.wordmark, exact: true }),
    discover.getByRole('link', { name: header.home, exact: true }),
  ]) {
    await page.goto('/#neuheiten');
    await expect(home).toHaveAttribute('href', '/');
    await home.click();
    await expect(page).toHaveURL('/');
  }
});

test('opens the category overview and keeps the footer new-arrivals anchor', async ({ page }) => {
  const discover = page.getByRole('contentinfo').getByRole('navigation', { name: text.discover });

  const categories = discover.getByRole('link', { name: text.categories, exact: true });
  await expect(categories).toHaveAttribute('href', '/kategorien');
  await categories.click();
  await expect(page).toHaveURL('/kategorien');
  await expect(categories).toHaveAttribute('aria-current', 'page');

  await discover.getByRole('link', { name: text.newArrivals, exact: true }).click();
  await expect(page).toHaveURL('/#neuheiten');
  await expect(page.getByRole('region', { name: sections.newArrivals, exact: true })).toBeInViewport();
});

test('shows planned destinations as noninteractive text', async ({ page }) => {
  const footer = page.getByRole('contentinfo');

  for (const [group, entries] of [
    [text.discover, text.plannedDiscover],
    [text.service, text.plannedService],
    [text.legal, text.plannedLegal],
  ] as const) {
    const navigation = footer.getByRole('navigation', { name: group, exact: true });
    for (const name of entries) {
      const entry = navigation.getByRole('listitem').filter({ hasText: name });
      await expect(entry).toBeVisible();
      await expect(entry.getByRole('link')).toHaveCount(0);
      await expect(entry.getByRole('button')).toHaveCount(0);
    }
  }
});
