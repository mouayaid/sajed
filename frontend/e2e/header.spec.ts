import { test, expect } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const searchName = { name: storefrontText.search.name, exact: true };

test.describe('SAJED header', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should display the storefront header', async ({ page }) => {
    const header = page.getByRole('banner');

    await expect(header).toBeVisible();
    await expect(header.getByRole('link', { name: storefrontText.header.wordmark })).toBeVisible();
    await expect(header.getByText(storefrontText.header.announcement, { exact: true })).toBeVisible();
  });

  test('should display the search input', async ({ page }) => {
    const searchInput = page.getByRole('searchbox', searchName);

    await expect(searchInput).toBeVisible();
    await expect(searchInput).toBeEditable();
    await expect(searchInput).toHaveAttribute('placeholder', storefrontText.search.placeholder);
  });

  test('should accept a search query', async ({ page }) => {
    const searchInput = page.getByRole('searchbox', searchName);

    await searchInput.fill(storefrontText.testData.searchQuery);

    await expect(searchInput).toHaveValue(
      storefrontText.testData.searchQuery
    );
  });

  test('should submit the search query to the catalogue', async ({ page }) => {
    const searchInput = page.getByRole('searchbox', searchName);

    await searchInput.fill(storefrontText.testData.searchQuery);
    await searchInput.press('Enter');

    await expect(page).toHaveURL(`/produkte?q=${encodeURIComponent(storefrontText.testData.searchQuery)}`);
    await expect(searchInput).toHaveValue(storefrontText.testData.searchQuery);
  });

  test('should allow the search query to be cleared', async ({ page }) => {
    const searchInput = page.getByRole('searchbox', searchName);

    await searchInput.fill(storefrontText.testData.searchQuery);

    await searchInput.clear();

    await expect(searchInput).toHaveValue('');
  });

  test('should expose an accessible search description and submit control', async ({ page }) => {
    const search = page.getByRole('search');
    await expect(search.getByRole('searchbox', searchName)).toHaveAccessibleDescription(
      storefrontText.search.helpMessage
    );
    await expect(
      search.getByText(
        storefrontText.search.helpMessage,
        { exact: true }
      )
    ).toBeVisible();
    await expect(search.getByRole('button', { name: storefrontText.search.submit })).toBeEnabled();
  });

  test('keeps the account disabled and links to the empty cart', async ({ page }) => {
    const header = page.getByRole('banner');

    const account = header.getByRole('button', { name: storefrontText.header.account, exact: true });
    await expect(account).toBeVisible();
    await expect(account).toBeDisabled();
    const cart = header.getByRole('link', { name: storefrontText.header.cart, exact: true });
    await expect(cart).toBeVisible();
    await expect(cart).toHaveAttribute('href', '/warenkorb');
    await cart.click();
    await expect(page).toHaveURL('/warenkorb');
    await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
  });

  test('shows desktop navigation at desktop viewport widths', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    const header = page.getByRole('banner');
    const navigation = header.getByRole('navigation', { name: storefrontText.header.navigation });

    await expect(navigation.getByRole('link', { name: storefrontText.header.home })).toHaveAttribute('href', '/');
    await expect(navigation.getByRole('link', { name: storefrontText.header.home })).toHaveAttribute('aria-current', 'page');
    await expect(navigation.getByRole('link', { name: storefrontText.menu.products })).toHaveAttribute('href', '/produkte');
    await expect(header.getByRole('button', { name: storefrontText.menu.open })).toBeHidden();
  });
});
