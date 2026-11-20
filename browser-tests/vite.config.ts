import { Array } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { RESTRICTED_GLOBALS } from '../site/scripts/vite/effect-replacements.ts';
import { STUDIO_LINT } from '../site/scripts/vite/oxlint.ts';

/**
 * Import pattern that bans relative paths in favor of the package's subpath imports, which Node resolves natively.
 */
const RELATIVE_IMPORT_PATTERN = { group: ['./*', '../*'], message: 'Import through #src/ or #tests/ instead of a relative path.' };

/**
 * Where a house rule or an Effect replacement does not apply in this package, each with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The CLI is local tooling like the Site's `scripts/`: it has no application runtime and its failures cross no wire.
    files: ['src/**'],
    rules: {
      'studio/no-detached-effect-run': 'off',
      'studio/no-effect-promise': 'off',
      'studio/no-encoded-failure-cause': 'off',
    },
  },
  {
    // Vite, Vitest and Playwright take their configuration as a default export; the configurations that extend the
    // Site's reach it by its path, and Node loads the overlay before any subpath import resolves.
    files: ['vite.config.ts', 'src/site/site-overlay.config.ts', 'src/seeding/seed.vitest.config.ts', 'src/browser/playwright.config.ts'],
    rules: {
      'eslint/no-restricted-imports': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // The seeding reuses the Site's test helpers, which belong to another package and are reached by their path.
    files: ['src/seeding/seeded-studio.ts', 'src/seeding/site-handler.ts'],
    rules: { 'eslint/no-restricted-imports': 'off' },
  },
  {
    // The Site's test helpers call the application through a Promise-returning request handler; this one forwards
    // each request to the running dev server with the platform's `fetch`.
    files: ['src/seeding/site-handler.ts'],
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
    files: ['src/browser/spec-outcome.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': ['error', { allow: ['node:util'] }],
    },
  },
  {
    // Specs are Playwright tests: its API is Promise-based and its files are named `*.spec.ts`, not Vitest suites.
    files: ['src/specs/**'],
    rules: {
      'effecttsgo/async-function': 'off',
      'vitest/consistent-test-filename': 'off',
    },
  },
  {
    // Effect's Node HTTP server takes the `createServer` of `node:http`.
    files: ['src/site/stand-in-server.ts'],
    rules: {
      'effecttsgo/node-builtin-import': 'off',
      'import/no-nodejs-modules': ['error', { allow: ['node:http'] }],
    },
  },
  {
    // The redirecting `fetch` runs inside workerd, loaded by the Site's dev server from outside the Site's dependency
    // graph, so it imports nothing and uses the platform's own string and array methods.
    files: ['src/site/outbound-redirects.ts'],
    rules: {
      'effecttsgo/prefer-effect-array': 'off',
      'effecttsgo/prefer-effect-string': 'off',
    },
  },
];

/**
 * The Site's lint configuration for this package: the same categories, presets and house rules, loaded from the Site,
 * with this package's import alias and exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  // The throwaway specs of a run, removed when it ends.
  ignorePatterns: ['generated-specs/**'],
  jsPlugins: ['eslint-plugin-perfectionist', '../site/tooling/lint/studio-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'eslint/no-restricted-imports': ['error', { patterns: [RELATIVE_IMPORT_PATTERN] }],
  },
};

export default defineConfig({
  fmt: {
    ignorePatterns: ['package-lock.json', 'generated-specs/**'],
    printWidth: 220,
    singleQuote: true,
    sortImports: true,
    sortPackageJson: { sortScripts: true },
  },
  lint: PACKAGE_LINT,
  test: {
    globals: true,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
