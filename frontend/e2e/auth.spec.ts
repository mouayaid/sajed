import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, expect } from "@playwright/test";

const fixtureEmail = process.env.SAJED_AUTH_TEST_EMAIL;
const mailDir = process.env.SAJED_AUTH_TEST_MAIL_DIR;
const sensitiveFields = ['email', 'password', 'token', 'rememberMe'];

function hasAuthQuery(url: string) {
  const parsed = new URL(url);
  return sensitiveFields.some(field => parsed.searchParams.has(field));
}

async function readToken(directory: string, address: string, prefix: string) {
  for (const file of await readdir(directory)) {
    const message = JSON.parse(await readFile(join(directory, file), 'utf8'));
    if (message.address === address && message.body.startsWith(`${prefix}: `)) return message.body.split(': ')[1];
  }
  throw new Error(`Missing development email for ${prefix}`);
}

test.describe("Authentifizierung", () => {
  test("exposes German login and registration controls", async ({ page }) => {
    await page.goto("/anmelden");
    await expect(page.getByRole("heading", { name: "Anmelden" })).toBeVisible();
    await expect(page.getByLabel("E-Mail-Adresse")).toBeEditable();
    await page.goto("/registrieren");
    await expect(page.getByRole("heading", { name: "Konto erstellen" })).toBeVisible();
    await expect(page.getByLabel("Passwort")).toBeEditable();
  });

  test("rejects a state-changing request without a CSRF token", async ({ request }) => {
    const response = await request.post("/api/auth/login", { data: { email: "nobody@example.invalid", password: "Invalid-Password-123!" } });
    expect(response.status()).toBe(400);
  });
});

test.describe('authentication forms without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const path of ['/registrieren', '/anmelden', '/bestaetigen', '/passwort-vergessen', '/passwort-zuruecksetzen']) {
    test(`${path} does not submit credentials or tokens`, async ({ page }) => {
      const submissions: string[] = [];
      await page.goto(path);
      page.on('request', request => {
        if (request.isNavigationRequest() || request.method() === 'POST' || hasAuthQuery(request.url())) submissions.push(request.method());
      });

      const form = page.locator('#main-content form');
      const submit = form.getByRole('button', { name: /Anmelden|Konto erstellen|Absenden/ });
      await expect(form).toHaveAttribute('method', 'post');
      await expect(form.getByLabel('E-Mail-Adresse')).toBeDisabled();
      for (const field of await form.locator('input').all()) await expect(field).toBeDisabled();
      await expect(submit).toBeDisabled();
      await expect(form.getByText('Dieses Formular benötigt JavaScript.')).toBeVisible();
      const bounds = await submit.boundingBox();
      expect(bounds).not.toBeNull();
      if (bounds) await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(path);
      expect(submissions).toEqual([]);
      expect(hasAuthQuery(page.url())).toBe(false);
    });
  }
});

test('completes the live login lifecycle through Next.js and preserves the merged cart', async ({ page, browser }) => {
  test.skip(!fixtureEmail || !mailDir, 'Run with node backend/tests/auth.integration.mjs --chromium for a live API and test mailbox');
  if (!fixtureEmail || !mailDir) return;
  const address = fixtureEmail;
  test.setTimeout(120_000);
  const password = 'Auth-browser-Initial-42!';
  const replacement = 'Auth-browser-Replacement-57!';
  const header = page.getByRole('banner');
  const cart = header.getByRole('link', { name: 'Warenkorb (2 Artikel)', exact: true });
  const account = header.getByRole('link', { name: 'Mein Konto', exact: true });
  const queries: string[] = [];
  page.on('request', request => {
    if (hasAuthQuery(request.url())) queries.push(new URL(request.url()).pathname);
  });

  async function submit(action: string, button: string, status: number) {
    const sent = page.waitForResponse(response => new URL(response.url()).pathname === `/api/auth/${action}` &&
      response.request().method() === 'POST', { timeout: 20_000 });
    await page.locator('#main-content form').getByRole('button', { name: button, exact: true }).click();
    expect((await sent).status()).toBe(status);
  }

  async function signIn(credential: string, remember: boolean) {
    await page.goto('/anmelden');
    await page.getByLabel('E-Mail-Adresse').fill(address);
    await page.getByLabel('Passwort').fill(credential);
    if (remember) await page.getByRole('checkbox', { name: 'Angemeldet bleiben' }).check();
    await submit('login', 'Anmelden', 200);
    await expect(account).toBeVisible();
  }

  await test.step('add an item as a guest, register and confirm email', async () => {
    await page.goto('/produkte/guertel');
    const buy = page.getByRole('region', { name: 'Auswahl und Kauf' });
    await buy.getByLabel('Farbe').selectOption('black');
    await buy.getByLabel('Länge').selectOption('85');
    await buy.getByRole('spinbutton', { name: 'Menge' }).fill('2');
    await buy.getByRole('button', { name: 'In den Warenkorb' }).click();
    await expect(cart).toBeVisible();

    await page.goto('/registrieren');
    await page.getByLabel('E-Mail-Adresse').fill(fixtureEmail);
    await page.getByLabel('Passwort').fill(password);
    await submit('register', 'Konto erstellen', 202);
    await expect(page).toHaveURL('/');

    await page.goto('/bestaetigen');
    await page.getByLabel('E-Mail-Adresse').fill(fixtureEmail);
    await page.getByLabel('Bestätigungs-Token').fill(await readToken(mailDir, fixtureEmail, 'Bestätigungs-Token'));
    await submit('confirm-email', 'Absenden', 200);
    await expect(page.getByText('E-Mail-Adresse bestätigt.')).toBeVisible();
  });

  await test.step('remember the login through reload and a new Chromium context', async () => {
    await signIn(password, true);
    await expect(cart).toBeVisible();
    await page.reload();
    await expect(account).toBeVisible();
    const cookie = (await page.context().cookies()).find(value => value.name === 'sajed.auth');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000);

    const context = await browser.newContext({ storageState: await page.context().storageState() });
    try {
      const resumed = await context.newPage();
      await resumed.goto(new URL('/konto', page.url()).href);
      await expect(resumed.getByText(`Angemeldet als ${fixtureEmail}.`)).toBeVisible();
    } finally {
      await context.close();
    }
  });

  await test.step('sign out from the header and start an empty guest cart', async () => {
    expect((await page.request.post('/api/auth/logout')).status()).toBe(400);
    expect((await page.request.get('/api/auth/me')).status()).toBe(200);
    const logout = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/logout');
    await header.getByRole('button', { name: 'Abmelden' }).click();
    expect((await logout).status()).toBe(204);
    await expect(header.getByRole('link', { name: 'Anmelden', exact: true })).toBeVisible();
    expect((await page.request.get('/api/auth/me')).status()).toBe(401);
    await header.getByRole('link', { name: 'Warenkorb (0 Artikel)', exact: true }).click();
    await expect(page).toHaveURL('/warenkorb');
    await expect(page.getByRole('heading', { name: 'Ihr Warenkorb ist leer' })).toBeVisible();
  });

  await test.step('reset the password and create a non-remembered session', async () => {
    await page.goto('/passwort-vergessen');
    await page.getByLabel('E-Mail-Adresse').fill(fixtureEmail);
    await submit('forgot-password', 'Absenden', 202);
    await page.goto('/passwort-zuruecksetzen');
    await page.getByLabel('E-Mail-Adresse').fill(fixtureEmail);
    await page.getByLabel('Reset-Token').fill(await readToken(mailDir, fixtureEmail, 'Reset-Token'));
    await page.getByLabel('Neues Passwort').fill(replacement);
    await submit('reset-password', 'Absenden', 200);
    await signIn(replacement, false);
    expect((await page.context().cookies()).find(value => value.name === 'sajed.auth')?.expires).toBe(-1);
    await expect(cart).toBeVisible();
    expect(queries).toEqual([]);
    expect(hasAuthQuery(page.url())).toBe(false);
  });
});
