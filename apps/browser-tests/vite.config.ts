import { RESTRICTED_GLOBALS } from '@studio/oxlint-config/effect-replacements';
import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports, which Node resolves natively.
 */
const RELATIVE_IMPORT_PATTERN = {
  group: ['./*', '../*'],
  message: 'Import through #src/ or #tests/ instead of a relative path.',
};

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
    // The capture script runs inside the page Playwright drives, where the document is what it measures.
    files: ['src/features/capture/api/specs/in-page.ts'],
    rules: {
      'studio/no-dom-outside-primitives': 'off',
    },
  },
  {
    // The CLI is local tooling like the Site's `scripts/`: it has no application runtime and its failures cross no wire.
    files: ['src/**', ...CONFIG_FILES],
    rules: {
      'studio/no-detached-effect-run': 'off',
      'studio/no-encoded-failure-cause': 'off',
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
      'effecttsgo/prefer-effect-array': 'off',
      'studio/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
      'studio/no-known-value-widening': 'off',
      'studio/no-unknown-returns': 'off',
      'studio/prefer-predicate-callback': 'off',
      'studio/prefer-predicate-combinators': 'off',
      'studio/prefer-predicate-guard': 'off',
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
    rules: {
      'effecttsgo/prefer-effect-array': 'off',
      'studio/no-url-constructor': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@studio/oxlint-config` with its house rules,
 * with this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  // The throwaway specs of a run, removed when it ends.
  ignorePatterns: ['generated-specs/**'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'eslint/no-restricted-imports': [
      'error',
      {
        patterns: [RELATIVE_IMPORT_PATTERN],
      },
    ],
  },
};

export default defineConfig({
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines and of the branches of the package's src/. The Playwright
    // specs (the `specs/` folders of src/) are tests themselves, run by Playwright in a browser rather than by these
    // suites, so they are left out of the measurement; every other source file counts.
    coverage: {
      exclude: ['src/**/specs/**'],
      include: ['src/**/*.ts'],
      provider: 'v8',
      thresholds: {
        branches: 90,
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
