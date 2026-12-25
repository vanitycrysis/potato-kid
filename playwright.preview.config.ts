import { defineConfig } from '@playwright/test';

// `npm run art:preview`: renders review captures of ChatGPT/Codex's art through the real
// engine (not a second composer), into .review/ (not tracked). Not part of CI.
// Two worktrees can capture at once if each has its own port: PK_PREVIEW_PORT=4184.
const port = Number(process.env.PK_PREVIEW_PORT ?? 4174);

export default defineConfig({
  testDir: 'tests/preview',
  // Each capture is its own page: run them side by side.
  fullyParallel: true,
  workers: 4,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    port,
    reuseExistingServer: false,
  },
});
