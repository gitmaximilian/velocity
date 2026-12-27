import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: process.env.CI ? 180_000 : 90_000,
  reporter: 'list',
  workers: process.env.CI ? 1 : 3,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4179/',
    channel: 'chrome',
    viewport: { width: 1100, height: 640 },
    locale: 'de-AT',
    launchOptions: {
      args: ['--mute-audio', '--ignore-gpu-blocklist', '--use-angle=metal'],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite preview --port 4179 --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4179/',
    reuseExistingServer: false,
  },
});
