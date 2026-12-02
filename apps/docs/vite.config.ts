import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { PRE_EFFECT_MODULE_RULES } from '@microeinhundert/oxlint-config/pre-effect-module';
import { HOUSE_LINT } from '@microeinhundert/oxlint-config/preset';
import { reactRouter } from '@react-router/dev/vite';
import tailwindcss from '@tailwindcss/vite';
import { Array } from 'effect';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { SITE_BASE } from '#src/shared/model/docs-site.ts';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The guides embed the files of `examples/` as their code examples, which the type check covers and the suites run:
    // each is a configuration as a reader writes one, harness-kit's `harness.config.ts` with its default export, beside
    // the executables it names, so they keep the folders the guides show rather than the package's layout.
    files: ['examples/**'],
    rules: {
      'house/package-layout': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // Vite and React Router take their configuration, and React Router a route's component and the route table, as a
    // module's default export.
    files: ['vite.config.ts', 'react-router.config.ts', 'src/app/root.tsx', 'src/app/routes.ts', 'src/pages/**/*-page.tsx'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // React Router calls the prerender list of its configuration and a route's loader itself, outside any application
    // runtime, and fumadocs calls the page renderer of the files for agents (`docs-llms.ts`) the same way: each starts
    // its own effect and hands its caller the promise it awaits.
    files: ['react-router.config.ts', 'src/pages/**/*-page.tsx', 'src/app/http/llms-full.ts', 'src/app/http/page-markdown.ts', 'src/app/http/social-card.ts', 'src/shared/lib/docs-llms.ts'],
    rules: {
      'house/no-detached-effect-run': 'off',
    },
  },
  {
    // The test run's setup makes this package the working directory the suites' workers start in, since they read
    // `content/`, `examples/` and `dist/` relative to it; Effect has no way to change it, so the setup calls Node's.
    files: ['tests/helpers/generated-pages-setup.ts'],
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
  {
    // A remark plugin changes the page's syntax tree in place, and must: fumadocs keys what it knows of a node (the
    // source of an embedded example, which the Markdown for agents reads) by the node itself, so linking a glossary term
    // replaces a node's children rather than copying the node.
    // Its patterns are built from the fixed glossary terms (`GLOSSARY_TERMS`), each letter escaped, never from input.
    files: ['src/shared/model/glossary-links.ts'],
    rules: {
      'house/no-mutation': 'off',
      'house/no-unchecked-dynamic-regexp': 'off',
      'house/readonly-types': 'off',
      'no-param-reassign': 'off',
    },
  },
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, and this
 * package's exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_LINT,
  overrides: [...(HOUSE_LINT.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig({
  // The build's asset URLs start with the path the site is served under, as React Router's `basename` does for routes.
  base: SITE_BASE,
  lint: PACKAGE_LINT,
  plugins: [fumadocsMdx(), tailwindcss(), reactRouter()],
  // React Router finds its configuration and `appDirectory` below Vite's root, which is the working directory unless
  // set, so `vp test --root apps/docs` from the repository root would look for `app/root.tsx` there.
  root: import.meta.dirname,
  test: {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's TypeScript modules; the
    // pages (`*.tsx`) are checked in the prerendered build instead.
    coverage: {
      enabled: COVERAGE,
      // `src/app/cli.ts` only runs `writeGeneratedPages` on Node's file system, as `npm run build` does before the
      // build reads the content; the suites run `writeGeneratedPages` itself.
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
    // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles `docs-source.ts` into the list of
    // the content's files, and a page's MDX with the `examples/` files its `<include>` embeds: a page the build generated
    // since would stay missing from a cached list, and an edited example from a cached page (`docs/conventions.md`, "Tests").
    fsModuleCache: false,
    // The suites read the generated pages of `content/docs/` as the build does, so the setup writes them first.
    globalSetup: ['tests/helpers/generated-pages-setup.ts'],
    // The guides' example tests run beside the suites, as a reader's project would run them.
    include: ['tests/**/*.test.ts', 'examples/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    unstubGlobals: true,
  },
});
