import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where the preset's application rules do not fit this package: every module is build tooling that Vite runs, with no
 * application runtime, so a plugin runs its own effects and its failures cross no wire.
 */
const BUILD_TOOLING_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/**'],
  rules: {
    'studio/no-detached-effect-run': 'off',
    'studio/no-effect-promise': 'off',
    'studio/no-encoded-failure-cause': 'off',
  },
};

/**
 * The DevTools server's start-up reports every cause of a failed start, defects included, to the Vite logger, the one
 * place a developer reads it.
 */
const DEVTOOLS_START_EXEMPTIONS: NonNullable<OxlintConfig['overrides']>[number] = {
  files: ['src/app/vite/studio-devtools.ts'],
  rules: {
    'studio/no-catch-cause': 'off',
  },
};

export default defineConfig({
  lint: {
    ...STUDIO_LINT,
    overrides: [...(STUDIO_LINT.overrides ?? []), BUILD_TOOLING_EXEMPTIONS, DEVTOOLS_START_EXEMPTIONS],
  },
  test: {
    // `npm run test:coverage` fails below 90% of the lines and of the branches of the package's src/, all of it.
    coverage: {
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
        lines: 90,
      },
    },
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
