import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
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
    // The package's entry names each module once, so that a tool imports the foundation from
    // `@microeinhundert/kit-foundation` instead of from deep paths; the same exemption as the entry of
    // `@microeinhundert/effect-kit`. The `./effect/platform-node` module is the curated list of `@effect/platform-node`
    // modules a tool's own `./effect/platform-node` subpath exposes, so it is a barrel by design.
    files: ['src/app/kit-foundation.ts', 'src/app/effect-platform-node.ts'],
    rules: {
      'house/no-re-export': 'off',
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    // A tool's bin runs these before it loads anything else, on whatever Node starts it, so they may not import Effect or
    // a module that does: they read Node's `process` global, reach `node:module` through `process.getBuiltinModule` once
    // the check has passed (an old Node fails to link a static import of an export it lacks before any code runs), and
    // use the language's own arrays, strings, numbers and comparisons.
    files: ['src/app/compile-cache.ts', 'src/app/supported-environment.ts'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
  {
    // A kit's command line ends its process once it has answered, also with 0, which Effect's `runMain` leaves to the
    // event loop: a configuration module that keeps a timer would otherwise hold the kit's caller. Only Node's `process`
    // ends a process, and importing `node:process` would read standard input when the module loads.
    files: ['src/app/process-exit.ts'],
    rules: {
      'no-restricted-properties': 'off',
      'unicorn/no-process-exit': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, and this
 * package's exemptions.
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
