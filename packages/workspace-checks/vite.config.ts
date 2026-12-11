import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The configuration's modules import `@microeinhundert/kit-foundation`, which is never a runtime dependency: it is
    // a devDependency that the package's build bundles, as every kit that builds on it does. Until the package has a
    // build and publishes only it (`files`), the rule cannot tell, and these modules run in the workspace alone.
    files: ['src/features/config/**/*.ts'],
    rules: {
      'house/declared-dependencies': 'off',
    },
  },
  {
    // The package's entries name each module once, so that a configuration and a repository's own Checks import the
    // library from `@microeinhundert/workspace-checks` and its `./testing` subpath instead of from deep paths, so they
    // are barrels by design.
    files: ['src/app/workspace-checks.ts', 'src/app/testing.ts'],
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
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // The repository checks list and read every tracked file, which takes seconds while a workspace-wide run loads the
    // machine.
    testTimeout: 30_000,
    unstubGlobals: true,
  },
});
