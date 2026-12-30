import { defineConfig } from '@playwright/test';

// npm test uses a browser that Playwright downloads once. Where that is too slow, use one that is already there:
// npx playwright test --project=chrome (or edge). CHROMIUM_PATH names one that is somewhere else.
export default defineConfig({
  testDir: 'tests',
  globalSetup: './tests/build-test-cars.js',
  fullyParallel: true,
  timeout: 120_000,
  reporter: 'list',
  use: {
    viewport: { width: 1024, height: 768 },
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], // 3D also without a graphics chip
    },
  },
  projects: [
    { name: 'downloaded' },
    { name: 'chrome', use: { channel: 'chrome' } },
    { name: 'edge', use: { channel: 'msedge' } },
  ],
});
