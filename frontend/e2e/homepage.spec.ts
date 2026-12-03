import { test, expect } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

test.describe('SAJED homepage', () => {
  test.beforeEach(async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
  });

  test('should load the homepage successfully', async ({ page }) => {
    await expect(page).toHaveTitle(
      new RegExp(storefrontText.brandName)
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', storefrontText.description);

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: storefrontText.hero.heading,
      })
    ).toBeVisible();
  });

  test('should use the configured document language', async ({ page }) => {
    await expect(page.locator('html')).toHaveAttribute(
      'lang',
      storefrontText.language
    );
  });

  test('should contain exactly one main landmark', async ({ page }) => {
    await expect(page.getByRole('main')).toHaveCount(1);
  });

  test('should display the categories section', async ({ page }) => {
    await expect(
      page.getByRole('heading', {
        name: storefrontText.sections.categories,
        exact: true,
      })
    ).toBeVisible();
  });

  test('shows both product sections', async ({ page }) => {
    for (const name of [storefrontText.sections.newArrivals, storefrontText.sections.featuredProducts]) {
      await expect(page.getByRole('region', { name })).toBeVisible();
    }
  });

  test('should navigate to new arrivals', async ({ page }) => {
    const discoverLink = page.getByRole('link', {
      name: storefrontText.hero.discoverButton,
      exact: true,
    });

    await discoverLink.click();

    await expect(page).toHaveURL(/#neuheiten$/);

    await expect(
      page.getByRole('heading', {
        name: storefrontText.sections.newArrivals,
        exact: true,
      })
    ).toBeVisible();
  });

  test('should navigate to the categories section', async ({ page }) => {
    const categoriesLink = page.getByRole('link', {
      name: storefrontText.hero.categoriesButton,
      exact: true,
    });

    await categoriesLink.click();

    await expect(page).toHaveURL(/#kategorien$/);

    await expect(
      page.getByRole('heading', {
        name: storefrontText.sections.categories,
        exact: true,
      })
    ).toBeVisible();
  });

  test('offers a keyboard skip link that moves focus to main content', async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, 'Keyboard traversal is exercised in desktop browser contexts.');
    const skip = page.getByRole('link', { name: storefrontText.skipLink, exact: true });

    // Playwright WebKit can omit links from Tab traversal depending on host settings.
    if (browserName === 'webkit') {
      await skip.focus();
    } else {
      await page.keyboard.press('Tab');
    }
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await expect(skip).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main-content$/);
    await expect(page.getByRole('main')).toBeFocused();
  });
});
