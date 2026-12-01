import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { PRE_EFFECT_MODULE_RULES } from '@studio/oxlint-config/pre-effect-module';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array, Config, Effect } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * The configuration files of the package root that Vite, Vitest and Playwright load: the Site's dev server overlay, the
 * seeding run's Vitest configuration and Playwright's configuration.
 */
const CONFIG_FILES = ['playwright.config.ts', 'seed.vitest.config.ts', 'site-overlay.config.ts'];

/**
 * Where a house rule or an Effect replacement does not apply in this package, each with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // These scripts run inside the page Playwright drives, where the document is what they measure.
    files: ['src/features/capture/api/specs/in-page.ts', 'src/shared/api/specs/page-dom.ts'],
    rules: {
      'studio/no-dom-outside-primitives': 'off',
    },
  },
  {
    // Vite and Playwright run their configuration files outside any application runtime.
    files: [...CONFIG_FILES],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // The specs run in Playwright's worker, whose Effects all go through the worker's own runtime (`node-runtime.ts`),
    // except `capture-environment.ts` (Config reads) and `recorded-test.ts`, which the next entry exempts.
    files: ['src/**/specs/**'],
    rules: {
      'studio/no-detached-effect-run': 'error',
    },
  },
  {
    // The capture spec reads its run's folders from the environment once at module scope, before any test runs; the
    // recorded case encodes one request body, a schema Effect that needs no service, in a Playwright fixture.
    files: ['src/features/capture/api/specs/capture-environment.ts', 'src/features/authoring/api/specs/recorded-test.ts'],
    rules: {
      'studio/no-detached-effect-run': 'off',
    },
  },
  {
    // Vite, Vitest and Playwright take their configuration as a default export.
    files: ['vite.config.ts', ...CONFIG_FILES],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // Node loads the overlay before any subpath import resolves, so it reaches its siblings by their path.
    files: ['site-overlay.config.ts'],
    rules: {
      'eslint/no-restricted-imports': 'off',
    },
  },
  {
    // The Site's test helpers call the application through a Promise-returning request handler; this one forwards
    // each request to the running dev server with the platform's `fetch`.
    files: ['src/features/seeding/api/site-handler.ts'],
    rules: {
      'effecttsgo/global-fetch': 'off',
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'fetch';
        }),
      ],
    },
  },
  {
    // Playwright colors its failure messages for a terminal; Node's own function removes the control characters.
    files: ['src/features/browser/model/spec-outcome.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:util'],
        },
      ],
    },
  },
  {
    // Specs are Playwright tests: its API is Promise-based and its files are named `*.spec.ts`, not Vitest suites.
    files: ['src/**/specs/**'],
    rules: {
      'effecttsgo/async-function': 'off',
      'vitest/consistent-test-filename': 'off',
    },
  },
  {
    // The functions Playwright runs inside the page are sent there as their source text, without imports or the
    // module's scope (a `Predicate` of `effect` is undefined there, as is every import and module constant): they use the
    // page's own arrays and checks, define their helpers inside, and return the JSON of the page's performance entries,
    // which the spec decodes with a Schema.
    files: ['src/features/capture/api/specs/in-page.ts'],
    rules: {
      ...PRE_EFFECT_MODULE_RULES,
      'studio/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
      'studio/no-unknown-returns': 'off',
      'studio/prefer-nullish-predicate': 'off',
      'unicorn/consistent-function-scoping': 'off',
    },
  },
  {
    // Effect's Node HTTP server takes the `createServer` of `node:http`.
    files: ['src/features/stand-in/lib/stand-in-server.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:http'],
        },
      ],
    },
  },
  {
    // The redirecting `fetch` runs inside workerd, loaded by the Site's dev server from outside the Site's dependency
    // graph, so it imports nothing and uses the platform's own string, array and URL methods.
    files: ['src/app/vite/outbound-redirects.ts'],
    rules: PRE_EFFECT_MODULE_RULES,
  },
];

/**
 * The lint configuration for this package: the shared preset of `@studio/oxlint-config` with its house rules,
 * with this package's exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  // The throwaway specs of a run, removed when it ends.
  ignorePatterns: ['generated-specs/**'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

/**
 * Whether this is the test run of `npm run test:coverage`, which sets `STUDIO_COVERAGE`; read as `Config.Boolean`. It
 * turns the coverage on here, so the script passes Vitest no flag and arguments after `npm run test:coverage --` (`run`,
 * files, `--coverage.include`) read as they would after `vp test`.
 */
const COVERAGE = Config.Boolean('STUDIO_COVERAGE').pipe(Config.withDefault(false), Effect.runSync);

export default defineConfig({
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's src/. The Playwright
    // specs (the `specs/` folders of src/) are tests themselves, run by Playwright in a browser rather than by these
    // suites, so they are left out of the measurement; every other source file counts.
    coverage: {
      enabled: COVERAGE,
      exclude: ['src/**/specs/**'],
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
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
