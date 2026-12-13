import { expect, test } from '@playwright/test';
import { collectPublicPageErrors } from './browser-errors';
import { storefrontText } from './constants/storefront-text';

test('hydrates the storefront without browser errors', async ({ page, isMobile }) => {
  const errors = collectPublicPageErrors(page);

  const profile = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/me');
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  expect((await profile).status()).toBe(401);
  await expect(page.getByRole('banner').getByRole('link', { name: 'Anmelden' })).toBeVisible();
  await expect(page).toHaveTitle(/SAJED/);
  if (!isMobile) {
    await page.setViewportSize({ width: 820, height: 900 });
  }
  await page.getByRole('button', { name: storefrontText.menu.open }).click();
  const dialog = page.getByRole('dialog', { name: storefrontText.menu.title });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: storefrontText.menu.close }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  expect(errors).toEqual([]);
});
