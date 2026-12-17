import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // This package is where git and `gh` are started: `working-copy.ts` and `github-cli.ts` make the commands every
    // other package runs through, and the suite of `hermeticGit` starts a git of its own as the code under test would.
    files: ['src/shared/lib/working-copy.ts', 'src/shared/lib/github-cli.ts', 'tests/helpers/hermetic-git.test.ts'],
    rules: {
      'house/no-raw-git-command': 'off',
    },
  },
  {
    // A git hook that runs the tests sets `GIT_DIR` in the test process's own environment; the test of `git` sets it
    // the same way, for its scope, to show the helper does not inherit it.
    files: ['tests/helpers/hermetic-git.test.ts'],
    rules: {
      'effecttsgo/process-env-in-effect': 'off',
      'eslint/no-restricted-properties': 'off',
      'house/no-mutation': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules,
 * and this package's exemptions.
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
    unstubGlobals: true,
  },
});
