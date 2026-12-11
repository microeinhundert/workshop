import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

import { MODEL_SUITES } from './tooling/test/test-settings.ts';

export default defineConfig({
  lint: HOUSE_PRESET,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of
    // it.
    coverage: {
      enabled: COVERAGE,
      include: ['src/**/*.ts'],
      provider: 'v8',
      // A failing suite still prints the coverage table and the thresholds it misses, so one run shows both.
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    // The model checks run in `npm run test:models` (tooling/test/test-settings.ts), not twice.
    exclude: [...configDefaults.exclude, ...MODEL_SUITES],
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // The repository checks list and read every tracked file, which takes seconds while a workspace-wide run loads the
    // machine.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
