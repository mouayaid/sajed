import type { Page } from '@playwright/test';

export function collectPublicPageErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    const text = message.text();
    // Chromium also logs the expected guest response to the shared profile probe.
    if (message.location().url.endsWith('/api/auth/me') &&
      text === 'Failed to load resource: the server responded with a status of 401 (Unauthorized)') return;
    if (message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(text))) errors.push(text);
  });
  return errors;
}
