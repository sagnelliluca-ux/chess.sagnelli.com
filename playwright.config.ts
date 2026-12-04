import { defineConfig, devices } from '@playwright/test';

/**
 * E2E runs against the web build with the mock backend, so CI needs no
 * WebKitGTK. A separate desktop smoke (tauri-driver) is run where feasible.
 * The Chromium binary location is provided via PLAYWRIGHT env on this machine.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: 'http://localhost:1420',
    trace: 'off',
    offline: false,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Allow pointing at a pre-installed Chromium (e.g. sandboxed CI images
        // where `playwright install` isn't run). Unset in normal CI.
        launchOptions: process.env.PW_CHROMIUM_PATH
          ? { executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'] }
          : undefined,
      },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 1420 --strictPort',
    url: 'http://localhost:1420',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
