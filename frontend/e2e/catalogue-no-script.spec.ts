import { expect, test } from '@playwright/test';
import { storefrontText } from './constants/storefront-text';

const { catalogue, filters } = storefrontText;
test.use({ javaScriptEnabled: false });

for (const [path, total, stocked] of [
  ['/produkte', catalogue.total, '19 Produkte'],
  ['/kategorien/geschenke', '6 Produkte', '5 Produkte'],
] as const) {
  test(`renders and submits native catalogue controls on ${path} without JavaScript`, async ({ page }) => {
    const tracking = 'requestSubmit=campaign&reset=tracking&tag=a&tag=b';
    const filtered = `${path}?${tracking}&inStock=true`;
    const response = await page.goto(filtered);
    expect(response?.status()).toBe(200);
    const results = page.getByRole('region', { name: filters.results });
    const count = results.getByRole('status');
    const form = page.getByRole('form', { name: filters.form });
    const sort = results.getByRole('combobox', { name: filters.sort });
    await expect(count).toHaveText(stocked);
    await expect(results.getByRole('article').first()).toBeVisible();
    await expect(form).toBeVisible();
    await expect(results.getByRole('button', { name: /^Filter(?:\s|$)/ })).toBeHidden();
    await expect(form.getByRole('checkbox', { name: filters.inStock })).toBeChecked();

    await sort.selectOption('price-desc');
    await results.getByRole('button', { name: filters.applySort }).click();
    await expect(page).toHaveURL(`${path}?sort=price-desc&${tracking}&inStock=true`);
    await expect(count).toHaveText(stocked);
    if (path === '/produkte') {
      await results.getByRole('link', { name: catalogue.next }).click();
      await expect(page).toHaveURL(`${filtered}&sort=price-desc&page=2`);
      await expect(results.getByRole('article').first()).toBeVisible();
    }

    await form.getByRole('textbox', { name: filters.min }).fill('1000,00');
    await form.getByRole('button', { name: filters.apply }).click();
    await expect(page).toHaveURL(`${path}?${tracking}&minPrice=1000&inStock=true&sort=price-desc`);
    await expect(count).toHaveText('0 Produkte');
    await expect(results.getByText(filters.empty)).toBeVisible();
    await results.getByRole('link', { name: filters.reset, exact: true }).click();
    await expect(page).toHaveURL(`${path}?${tracking}&sort=price-desc`);
    await expect(count).toHaveText(total);
    await expect(form.getByRole('textbox', { name: filters.min })).toHaveValue('');
  });
}
