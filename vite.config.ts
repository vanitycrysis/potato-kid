import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vitest/config';

/**
 * The SIL OFL (condition 2) requires the licence to travel with the font. Vite emits the
 * bundled font as a hashed asset but knows nothing of its licence, so emit the full text
 * beside it in every build (Codex review, PR #24).
 */
function fontLicence(): Plugin {
  return {
    name: 'font-licence',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'assets/PatrickHand-OFL.txt',
        source: readFileSync('assets/fonts/patrick-hand/OFL.txt', 'utf8'),
      });
    },
  };
}

/** `vite build --mode release`: the build players get, without the test hooks (`src/testHooks.ts`). */
const RELEASE = 'release';

/** Fails a release build that still carries the test hooks. */
function noTestHooks(): Plugin {
  return {
    name: 'no-test-hooks',
    apply: (_config, { mode }) => mode === RELEASE,
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'chunk' && file.code.includes('__PK__')) this.error(`${file.fileName} carries the test hooks`);
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  define: { __TEST_HOOKS__: JSON.stringify(mode !== RELEASE) },
  // Relative base so the same build works on GitHub Pages (sub-path) and inside Capacitor.
  base: './',
  // The app ships inside the APK and loads from local files, so one ~0.5 MB chunk (mostly
  // PixiJS) costs no network time; the default 500 kB advisory doesn't apply here.
  build: { target: 'es2022', chunkSizeWarningLimit: 1024 },
  plugins: [fontLicence(), noTestHooks()],
  test: {
    include: ['src/**/*.test.ts'],
  },
}));
