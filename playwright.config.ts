import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 90_000,
  workers: process.env.CI ? 1 : 3,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: 'http://127.0.0.1:4179/',
    channel: process.env.CI ? undefined : 'chrome',
    viewport: { width: 1100, height: 640 },
    locale: 'de-AT',
    launchOptions: {
      args: [
        '--mute-audio',
        '--ignore-gpu-blocklist',
        ...(process.env.CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal']),
      ],
    },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npx vite preview --port 4179 --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4179/',
    reuseExistingServer: false,
  },
});
