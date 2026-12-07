import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.playwright.ts',
  timeout: 60_000,
  outputDir: './test-results',
  use: {
    baseURL: 'http://127.0.0.1:5194',
    viewport: { width: 1440, height: 1100 },
    trace: 'off',
    video: 'off',
  },
  webServer: {
    command: 'bun run dev --host 127.0.0.1 --port 5194',
    url: 'http://127.0.0.1:5194',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 1100 },
        launchOptions: {
          args: ['--use-gl=angle', '--use-angle=swiftshader'],
        },
      },
    },
  ],
})
