import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // Vite takes its configuration as a default export.
    files: ['vite.config.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // `failedWith` (shared/model/validation-failures.ts) returns a handler that fails with a validation failure; a rule reads
    // one file, so it cannot see that from the modules that import it.
    files: ['src/**/*.ts'],
    rules: {
      'house/no-swallowed-file-system-error': [
        'error',
        {
          failingHandlerFactories: [
            {
              from: '#src/shared/model/validation-failures.ts',
              name: 'failedWith',
            },
          ],
        },
      ],
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, with
 * this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/, all of it.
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
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
