import { defineConfig, devices } from '@playwright/test';

/** Another one lets two checkouts run their tests at the same time. */
const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: 'tests/e2e',
  // One spec file per area (docs/TESTING.md). A file's tests run in order in one worker;
  // files run side by side. CI keeps one worker per runner and splits the files across
  // runners with --shard instead (.github/workflows/ci.yml): the timing-sensitive tests
  // are tuned for an unloaded machine.
  workers: process.env.CI ? 1 : 4,
  // CI draws the map in software, so the longest walks through the menus take over half a
  // minute there (#165). What a test waits for keeps Playwright's own 5 s, so a thing that
  // never comes still fails as soon.
  timeout: process.env.CI ? 60_000 : 30_000,
  use: { baseURL: `http://localhost:${PORT}`, ...devices['Pixel 7'] },
  webServer: {
    command: `npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
