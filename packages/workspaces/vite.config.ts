import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // `markedFiles` is called at the top level of a harness configuration, which every hook call imports again in a new
    // process: it imports nothing but Node and runs git synchronously, since an import of Effect from source would
    // cost more than the hook may take. Its test builds its fixture repositories the same way.
    files: ['tooling/marked-files.ts', 'tests/tooling/marked-files.test.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:child_process', 'node:process'],
        },
      ],
    },
  },
  {
    // The same module, for the same reason, uses the native string and array methods and comparisons instead of
    // Effect's.
    files: ['tooling/marked-files.ts'],
    rules: {
      'effecttsgo/prefer-effect-array': 'off',
      'effecttsgo/prefer-effect-string': 'off',
      'house/prefer-predicate-guard': 'off',
      'house/prefer-string-emptiness': 'off',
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
