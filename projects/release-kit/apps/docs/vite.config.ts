import { docsSiteConfig } from '@microeinhundert/docs/app/vite/vite-site.ts';
import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { RESTRICTED_GLOBALS } from '@microeinhundert/oxlint-config/effect-replacements';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { Array } from 'effect';
import { defineConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

/**
 * Where a house rule does not apply in this package, with its reason.
 */
const PACKAGE_EXEMPTIONS: NonNullable<OxlintConfig['overrides']> = [
  {
    // The guides embed the files of `examples/` as their code examples, which the type check covers: each is a
    // `release.config.ts` as a reader writes one, with its default export, so they keep the folders the guides show
    // rather than the package's layout.
    files: ['examples/**'],
    rules: {
      'house/package-layout': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // Vite and React Router take their configuration as a module's default export, and the shell's app the contribution
    // as the default export of its module.
    files: ['vite.config.ts', 'react-router.config.ts', 'src/app/contribution.ts'],
    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    // React Router calls the prerender list of its configuration outside any application runtime.
    files: ['react-router.config.ts'],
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
];

/**
 * The lint configuration for this package: the shared preset of `@microeinhundert/oxlint-config` with its house rules, and this
 * package's exemptions.
 */
const PACKAGE_LINT: OxlintConfig = {
  ...HOUSE_PRESET,
  overrides: [...(HOUSE_PRESET.overrides ?? []), ...PACKAGE_EXEMPTIONS],
};

export default defineConfig(({ mode }) => {
  return {
    ...docsSiteConfig({
      directory: import.meta.dirname,
      // The suites need the contribution, not the routing: React Router's plugin would write its route typings into this
      // package's sources whenever they run.
      framework: mode !== 'test',
    }),
    lint: PACKAGE_LINT,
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
      // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles the contribution's collection into
      // the list of the content's files, and a page's MDX with the `examples/` files its `<include>` embeds: a page the build
      // generated since would stay missing from a cached list, and an edited example from a cached page
      // (`docs/conventions.md`, "Tests").
      fsModuleCache: false,
      // The suites read the generated pages of `content/docs/` as the build does, so the setup writes them first.
      globalSetup: ['tests/helpers/generated-pages-setup.ts'],
      include: ['tests/**/*.test.ts'],
      isolate: false,
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});
