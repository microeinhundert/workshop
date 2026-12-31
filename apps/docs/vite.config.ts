import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { type Exemptions, HOUSE_COVERAGE, packageConfig } from '@microeinhundert/oxlint-config/package-config';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';

import { docsSiteConfig } from '#src/app/vite/vite-site.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * The base path the shell's own tests build and serve the fixture under; the environment's value never reaches them.
 */
const FIXTURE_BASE = '/fixture-base/';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: Exemptions = [
  {
    // React Router takes a route's component and the route table as a module's default export, and the app takes a
    // project's contribution as the default export of its module.
    files: ['src/app/root.tsx', 'src/app/routes.ts', 'src/pages/**/*-page.tsx', 'tests/fixtures/**/contribution.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // Vite calls a configuration and a plugin's hooks (the virtual module, the read of the sources when
    // a build starts), React Router calls a route's loader, the prerender list and the build end of its
    // configuration, and fumadocs calls the page renderer of the files for agents (`docs-llms.ts`,
    // which answers their routes too) and the remark plugin of the glossary's links, each outside any
    // application runtime: each starts its own effect and hands its caller the promise it awaits.
    files: [
      'src/app/vite/glossary-links-plugin.ts',
      'src/app/vite/react-router-site.ts',
      'src/app/vite/site-location.ts',
      'src/app/vite/docs-site-plugin.ts',
      'src/app/vite/source-record-plugin.ts',
      'src/app/vite/generated-pages-setup.ts',
      'src/pages/**/*-page.tsx',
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
    },
  },
  {
    // How many threads the machine has, which Effect offers no API for.
    files: ['tests/helpers/pages-at-once.ts'],
    rules: {
      'import/no-nodejs-modules': [
        'error',
        {
          allow: ['node:os'],
        },
      ],
    },
  },
  {
    // The global setup of a contribution's test run makes the contribution's folder the
    // working directory the suites' workers start in, since they read `content/`, `examples/`
    // and `dist/` relative to it; Effect has no way to change it, so the setup calls Node's.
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
    files: ['tests/helpers/in-page-entries.ts', 'tests/helpers/in-page-fit.ts', 'tests/helpers/in-page-focus.ts', 'tests/helpers/in-page-line-breaks.ts', 'tests/helpers/in-page-search-results.ts'],
    rules: {
      ...PRE_EFFECT_MODULE_RULES,
      // `house/no-import-in-page-function` keeps a function's helpers inside it, so its lines cannot be split off.
      'eslint/max-lines-per-function': 'off',
      'house/no-import-in-page-function': [
        'error',
        {
          everyFunction: true,
        },
      ],
      'unicorn/consistent-function-scoping': 'off',
    },
  },
  {
    // The component that listens to the whole document, for how the reader points, and the one that asks
    // whether the reader is near it and hears from its frame reach it in a React effect (`useEffect`).
    files: ['src/shared/ui/pointer-mark.tsx', 'src/shared/ui/story.tsx'],
    rules: {
      'house/no-direct-dom': 'off',
    },
  },
  {
    // A remark plugin changes the page's syntax tree in place, and must: fumadocs keys what it knows of a node (the
    // source of an embedded example, which the Markdown for agents reads) by the node itself, so linking a glossary
    // term replaces a node's children rather than copying the node.
    files: ['src/shared/model/glossary-links.ts'],
    rules: {
      'house/no-mutation': 'off',
      'house/readonly-types': 'off',
      'no-param-reassign': 'off',
    },
  },
  {
    // The patterns are built from the terms of a project's own `GLOSSARY.md`, each escaped, never from input.
    files: ['src/shared/model/term-uses.ts'],
    rules: {
      'house/no-unchecked-dynamic-regexp': 'off',
    },
  },
  {
    // The code examples are set in the highlighter's colour themes named for GitHub, which is all of it they use.
    files: ['src/app/vite/mdx-options.ts'],
    rules: {
      'house/vendor-module-name': 'off',
    },
  },
];

export default defineConfig(
  packageConfig({
    ...docsSiteConfig({
      basePath: FIXTURE_BASE,
      directory: `${import.meta.dirname}/tests/fixtures/projects/fixture/apps/docs`,
      framework: false,
      profile: PROFILE,
      // A repository of its own beside the fixture project: a manifest above the fixture's sources would become the
      // `package.json` their `#src/*` imports resolve through.
      repositoryRoot: `${import.meta.dirname}/tests/fixtures/repository`,
      root: import.meta.dirname,
    }),
    exemptions: PACKAGE_EXEMPTIONS,
    test: {
      // The pages (`*.tsx`) are checked in the prerendered build of each project's sub-site instead;
      // `src/app/cli.ts` only runs the command tree on Node's platform, in a process of its own.
      coverage: {
        ...HOUSE_COVERAGE,
        exclude: ['src/app/cli.ts'],
      },
      // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles
      // the fixture's collection into the list of its content's files: an edited page
      // would stay stale in a cached list (docs/conventions/tests.md#the-module-cache).
      fsModuleCache: false,
    },
  }),
);
