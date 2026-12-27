import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { defineConfig } from 'vite-plus';

/**
 * Where a house rule or an Effect replacement does not apply in this package, each with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // Playwright loads its configuration outside any application runtime, and a configuration file exports the
    // configuration itself, so `defineBrowserTests` hands it over as a promise; the configurations of `check` and of a
    // case's spec read their run from the environment once at module scope, before any test runs.
    files: ['case.config.ts', 'playwright.config.ts', 'src/features/config/lib/define-browser-tests.ts', 'src/features/check/api/specs/check-environment.ts', 'src/features/run/api/specs/case-environment.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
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
    // The function Playwright runs inside the page is sent there as its source text, without imports or the module's
    // scope: it uses the page's own document, arrays and promises.
    files: ['src/features/page-checks/api/specs/in-page.ts'],
    rules: {
      ...PRE_EFFECT_MODULE_RULES,
      'house/no-dom-outside-primitives': 'off',
      'house/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
    },
  },
  {
    // Playwright colors its failure messages for a terminal; Node's own function removes the control characters.
    files: ['src/features/run/model/spec-outcome.ts'],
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
    // The fixture site's server hands `NodeHttpServer` the Node server it serves on, which only `node:http` makes.
    files: ['tests/fixtures/site-server.ts'],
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
    // The package runs Playwright and nothing else.
    files: ['src/**'],
    rules: {
      'house/vendor-module-name': [
        'error',
        {
          subjects: ['playwright'],
        },
      ],
    },
  },
  {
    // The command line chooses the default model, as it composes the planner that asks it.
    files: ['src/app/cli/planning-flags.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
  {
    // Written for Claude and for GitHub without saying so in their names; they wait for their renames (#3021).
    files: ['src/features/plan/model/case-selection.ts', 'src/features/pull-request/api/pull-request-checkout.ts', 'src/features/pull-request/api/pull-request-comments.ts', 'src/features/pull-request/api/pull-requests.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // The Playwright specs (the `specs/` folders of src/) run in Playwright's runner, not in these suites, so they
      // are left out of the measurement; the tests that run `check` show they work.
      coverage: {
        ...HOUSE_COVERAGE,
        exclude: ['src/**/specs/**'],
      },
    },
  }),
);
