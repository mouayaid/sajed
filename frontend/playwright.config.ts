import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('E2E_PORT must be an integer from 1 to 65535.');
}
const hostname = '127.0.0.1';
const baseURL = `http://${hostname}:${port}`;
const serverScript = process.env.E2E_SERVER === 'production' ? 'start' : 'dev';

export default defineConfig({
  testDir: './e2e',
  testIgnore: '**/responsive.spec.ts',

  // Test execution
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  timeout: 30_000,

  // Test reporting
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],

  // Shared browser settings
  use: {
    baseURL,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',

    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  // Desktop and mobile browsers
  projects: [
    {
      name: 'chromium',
      testIgnore: [],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'mobile-chrome',
      grepInvert: /@desktop-filters\b/,
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'mobile-safari',
      grepInvert: /@desktop-filters\b/,
      use: { ...devices['iPhone 12'] },
    },
  ],

  // Automatically start SAJED
  webServer: {
    command: `npm run ${serverScript} -- --hostname ${hostname} --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
