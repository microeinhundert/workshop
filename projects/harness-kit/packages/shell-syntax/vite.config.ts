import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // These suites hand the parser and the renderer command lines to read, `git` and `gh` among them; none is run.
    files: ['tests/features/invocation/model/command-rendering.test.ts', 'tests/features/parser/model/parse.test.ts'],
    rules: {
      'house/no-raw-git-command': 'off',
    },
  },
  {
    // The syntax tree is recursive: a script holds commands, which hold scripts, so some class names one declared after
    // it, inside the `Schema.suspend` thunk that defers reading it until the class exists. For the same reason it is
    // one module past the line limit: every node from a word to a script is on that cycle, and splitting it would make
    // two modules that import each other as they load.
    files: ['src/features/syntax/model/syntax-tree.ts'],
    rules: {
      'eslint/max-lines': 'off',
      'eslint/no-use-before-define': 'off',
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
