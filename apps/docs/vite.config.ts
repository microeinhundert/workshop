import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { docsSiteConfig } from '#src/app/vite/vite-site.ts';

/**
 * The base path the shell's own tests build and serve the fixture under; the environment's value never reaches them.
 */
const FIXTURE_BASE = '/fixture-base/';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // React Router takes a route's component and the route table as a module's default export, and the app takes a
    // project's contribution as the default export of its module.
    files: ['src/app/root.tsx', 'src/app/routes.ts', 'src/pages/**/*-page.tsx', 'tests/fixtures/**/contribution.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // Vite calls a configuration and a plugin's hooks (the virtual module, the read of the sources when a build
    // starts), React Router calls a route's loader, the prerender list and the build end of its configuration, and
    // fumadocs calls the page renderer of the files for agents (`docs-llms.ts`), each outside any application runtime:
    // each starts its own effect and hands its caller the promise it awaits.
    files: [
      'src/app/vite/react-router-site.ts',
      'src/app/vite/site-location.ts',
      'src/app/vite/docs-site-plugin.ts',
      'src/app/vite/source-record-plugin.ts',
      'src/app/vite/generated-pages-setup.ts',
      'src/app/generated-pages-main.ts',
      'src/pages/**/*-page.tsx',
      'src/app/http/llms-full.ts',
      'src/app/http/page-markdown.ts',
      'src/app/http/social-card.ts',
      'src/shared/lib/docs-llms.ts',
    ],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // The suites in `tests/suites/` are test files the docs apps of the projects register by importing them, so they
    // take the relaxations of a test file: a suite groups its cases in one callback.
    files: ['tests/suites/**'],
    rules: {
      'eslint/max-lines-per-function': 'off',
      'eslint/max-nested-callbacks': ['error', 5],
      'eslint/max-statements': 'off',
    },
  },
  {
    // The global setup of a contribution's test run makes the contribution's folder the working directory the suites'
    // workers start in, since they read `content/`, `examples/` and `dist/` relative to it; Effect has no way to change
    // it, so the setup calls Node's.
    files: ['src/app/vite/generated-pages-setup.ts'],
    rules: {
      'eslint/no-restricted-globals': [
        'error',
        ...Array.filter(RESTRICTED_GLOBALS, ({ name }) => {
          return name !== 'process';
        }),
      ],
    },
  },
  {
    // The functions the browser suites run inside the page are sent there as their source text, without imports or the
    // module's scope (`Array` of `effect` is undefined there, as is every import and module constant): they use the
    // page's own arrays, strings and numbers, define their helpers inside, and measure the document.
    files: ['tests/helpers/in-page.ts'],
    rules: {
      ...PRE_EFFECT_MODULE_RULES,
      'house/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
      'unicorn/consistent-function-scoping': 'off',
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
  ...docsSiteConfig({
    basePath: FIXTURE_BASE,
    directory: `${import.meta.dirname}/tests/fixtures/projects/fixture/apps/docs`,
    framework: false,
    root: import.meta.dirname,
  }),
  lint: PACKAGE_LINT,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's TypeScript
    // modules; the pages (`*.tsx`) are checked in the prerendered build of each project's sub-site instead.
    coverage: {
      enabled: COVERAGE,
      // `src/app/cli.ts` only runs the assembler on Node's file system; the suites run the assembler itself.
      exclude: ['src/app/cli.ts'],
      include: ['src/**/*.ts'],
      provider: 'v8',
      reportOnFailure: true,
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
      },
    },
    // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles the fixture's collection into the
    // list of its content's files: an edited page would stay stale in a cached list (docs/conventions.md#tests).
    fsModuleCache: false,
    include: ['tests/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
