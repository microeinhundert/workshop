import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The package's entry names each constructor and the Checks the root configuration places once, so that the
    // configuration imports them from `@microeinhundert/repository-checks` instead of from deep paths, so it is a
    // barrel by design.
    files: ['src/app/repository-checks.ts'],
    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with this package's
 * exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  lint: PACKAGE_LINT,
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
    // Stops a direct run without workspace-checks' build with the build named, not with seven resolve errors.
    globalSetup: ['tests/helpers/workspace-checks-build.ts'],
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // Each Check's suite makes git repositories, which takes seconds while a workspace-wide run loads the machine.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
