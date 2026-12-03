import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

test('hydrates the storefront without browser errors', async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(message.text()))) {
      errors.push(message.text());
    }
  });

  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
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
