import { expect, test, type Page } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { menu, header, hero } = storefrontText;

function drawerControls(page: Page) {
  const trigger = page.getByRole('button', { name: menu.open, exact: true });
  const dialog = page.getByRole('dialog', { name: menu.title, exact: true });
  const close = dialog.getByRole('button', { name: menu.close, exact: true });
  return { trigger, dialog, close };
}

test.beforeEach(async ({ page, isMobile }) => {
  if (!isMobile) {
    await page.setViewportSize({ width: 820, height: 900 });
  }
  await page.goto('/');
});

test('opens an accessible drawer and closes it with the close button', async ({ page }) => {
  const { trigger, dialog, close } = drawerControls(page);
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.click();

  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toHaveAccessibleDescription(hero.heading);
  const navigation = dialog.getByRole('navigation', { name: menu.navigation, exact: true });
  await expect(navigation.getByRole('link', { name: header.home, exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(navigation.getByRole('link', { name: menu.products, exact: true })).toHaveAttribute('href', '/produkte');
  await expect(navigation.getByRole('link', { name: menu.cart, exact: true })).toHaveAttribute('href', '/warenkorb');

  await close.click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

test('keeps keyboard focus in the drawer and restores it after Escape', async ({ page, isMobile, browserName }) => {
  test.skip(isMobile, 'Keyboard focus traversal is exercised in desktop browser contexts.');
  const { trigger, dialog, close } = drawerControls(page);
  const search = dialog.getByRole('searchbox', { name: 'Produkte suchen' });
  const searchSubmit = dialog.getByRole('button', { name: 'Suchen', exact: true });
  const home = dialog.getByRole('link', { name: header.home, exact: true });
  const products = dialog.getByRole('link', { name: menu.products, exact: true });
  const categories = dialog.getByRole('link', { name: storefrontText.categoryBrowsing.label, exact: true });
  const account = dialog.getByRole('link', { name: 'Mein Konto', exact: true });
  const cart = dialog.getByRole('link', { name: menu.cart, exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();

  for (const [key, target] of [
    ['Shift+Tab', cart], ['Tab', close], ['Tab', search], ['Tab', searchSubmit],
    ['Tab', home], ['Tab', products], ['Tab', categories], ['Tab', account], ['Tab', cart],
  ] as const) {
    await page.keyboard.press(key);
    if (browserName === 'webkit') {
      // Link traversal in WebKit can depend on the host's keyboard settings.
      await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    } else {
      await expect(target).toBeFocused();
    }
  }

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('closes the drawer when the homepage link is selected', async ({ page }) => {
  const { trigger, dialog } = drawerControls(page);
  await trigger.click();
  await dialog.getByRole('link', { name: header.home, exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/');
});

test('closes the drawer when its backdrop is pressed', async ({ page, hasTouch }) => {
  const { trigger, dialog, close } = drawerControls(page);
  await trigger.click();
  await expect(close).toBeInViewport();
  const viewport = page.viewportSize()!;
  const x = viewport.width - 5;
  const y = Math.round(viewport.height / 2);
  if (hasTouch) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.click(x, y);
  }

  await expect(dialog).toBeHidden();
});

test('locks background scrolling until the drawer closes', async ({ page }) => {
  const { trigger, dialog, close } = drawerControls(page);
  const scrollIsLocked = () => page.evaluate(() =>
    [document.documentElement, document.body].some((element) => {
      const style = getComputedStyle(element);
      return ['hidden', 'clip'].includes(style.overflowY) || style.position === 'fixed';
    })
  );

  await expect.poll(scrollIsLocked).toBe(false);
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect.poll(scrollIsLocked).toBe(true);
  await close.click();
  await expect.poll(scrollIsLocked).toBe(false);
});
