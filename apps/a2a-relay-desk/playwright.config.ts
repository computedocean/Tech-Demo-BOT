import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.playwright.ts',
  timeout: 90_000,
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:5198',
    viewport: { width: 1440, height: 1100 },
    trace: 'off',
    video: 'on',
    channel: 'chrome',
  },
  webServer: {
    command: 'bun run dev',
    url: 'http://127.0.0.1:5198',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1100 }, channel: 'chrome' },
    },
  ],
})
