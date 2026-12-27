import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // GitHub has no graphics card: smaller picture, more patience
  timeout: process.env.CI ? 240_000 : 90_000,
  reporter: 'list',
  workers: process.env.CI ? 1 : 3,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:4179/',
    channel: process.env.CI ? undefined : 'chrome',
    viewport: process.env.CI ? { width: 800, height: 466 } : { width: 1100, height: 640 },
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
