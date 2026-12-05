import { defineConfig, devices } from '@playwright/test'

/**
 * Browser checks of the ready-made React inbox (INB-21, INB-23): a demo page over the real core and a fake of the inbox routes, in light and dark,
 * at 1280, 820 and 390 px, with axe, the keyboard and measured hit areas. Nothing leaves the machine.
 *
 *   npx playwright test
 *
 * The port is not one of the dev environment (5173, 8080, 8081, 3100); change it with INBOX_E2E_PORT.
 */
const port = Number(process.env.INBOX_E2E_PORT || 4391)

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'en-US', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `node e2e/build.mjs && node e2e/serve.mjs`,
    env: { INBOX_E2E_PORT: String(port) },
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
