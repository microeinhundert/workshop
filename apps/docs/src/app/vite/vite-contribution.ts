import { COVERAGE } from '@microeinhundert/oxlint-config/coverage-run';
import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import type { UserConfig } from 'vite-plus';
import type { OxlintConfig } from 'vite-plus/lint';

import { docsSiteConfig } from '#src/app/vite/vite-site.ts';

/**
 * The lint overrides of a configuration.
 */
type Exemptions = NonNullable<OxlintConfig['overrides']>;

/**
 * What a contribution's `vite.config.ts` gives the shell: its docs app's folder, the Vite mode it runs in, and the
 * exemptions from the house rules that are its own.
 */
export interface DocsContributionOptions {
  readonly directory: string;
  /**
   * Where a house rule does not apply in the contribution beyond its layout, each with its reason.
   */
  readonly exemptions?: Exemptions;
  /**
   * Vite's mode: a test run needs the contribution, not the routing, so React Router's plugin stays out of `test`.
   */
  readonly mode: string;
}

/**
 * Where a house rule does not apply in every docs contribution by its layout, with its reason.
 */
const LAYOUT_EXEMPTIONS: Exemptions = [
  {
    // The guides embed the files of `examples/` as their code examples, which the type check covers and the suites may
    // run: each is a configuration as a reader writes one, with its default export, beside the files it names, so they
    // keep the folders the guides show rather than the package's layout.
    files: ['examples/**'],
    rules: {
      'house/package-layout': 'off',
      'import/no-default-export': 'off',
    },
  },
  {
    // An example is copied into a reader's own configuration, which owes the reader no Effect module: the native
    // `.filter`, `.join` or `.includes` reads as the reader writes it, and Effect's `Array` would add an import the
    // example does not need to show.
    files: ['examples/**'],
    rules: {
      'effecttsgo/prefer-effect-array': 'off',
    },
  },
  {
    // The shell's app takes the contribution as the default export of its module.
    files: ['src/app/contribution.ts'],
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
];

/**
 * The lint configuration of a contribution: the shared preset of `@microeinhundert/oxlint-config` with its house
 * rules, the exemptions its layout needs, and its own.
 */
const contributionLint = (exemptions: Exemptions): OxlintConfig => {
  return {
    ...HOUSE_PRESET,
    overrides: [...(HOUSE_PRESET.overrides ?? []), ...LAYOUT_EXEMPTIONS, ...exemptions],
  };
};

/**
 * The test run of a contribution: the suites of its `tests/` and the tests of its `examples/`, as a reader's project
 * would run them, after the shell's global setup has written the pages its build generates.
 */
const contributionTest = (): NonNullable<UserConfig['test']> => {
  return {
    // `npm run test:coverage` fails below 90% of the lines, the branches or the functions of the package's TypeScript
    // modules; the pages (`*.tsx`) are checked in the prerendered build instead.
    coverage: {
      enabled: COVERAGE,
      // `src/app/cli.ts` only runs the page generator on Node's file system, as `npm run build` does before the build
      // reads the content; the suites run the generator itself.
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
    // the list of the content's files, and a page's MDX with the `examples/` files its `<include>` embeds: a page the
    // build generated since would stay missing from a cached list, and an edited example from a cached page
    // (`docs/conventions.md`, "Tests").
    fsModuleCache: false,
    // The suites read the generated pages of `content/docs/` as the build does, so the setup writes them first.
    globalSetup: [`${import.meta.dirname}/generated-pages-setup.ts`],
    include: ['tests/**/*.test.ts', 'examples/**/*.test.ts'],
    isolate: false,
    restoreMocks: true,
    // The tests of `examples/` are shown on the pages as a reader writes them, without a timeout of their own, and one
    // that runs a hook loads its configuration first: under the root check's load that took longer than Vitest's 5 s.
    testTimeout: 30_000,
    unstubGlobals: true,
  };
};

/**
 * The whole Vite configuration of a docs contribution, from its folder alone: the site's plugins and base
 * (`docsSiteConfig`), the lint of the house preset with the exemptions its layout needs and its own, and the test run
 * with the shell's page generator. The contribution's `vite.config.ts` keeps only what is its own.
 */
export const docsContributionConfig = ({ directory, exemptions = [], mode }: DocsContributionOptions): UserConfig => {
  return {
    ...docsSiteConfig({
      directory,
      framework: mode !== 'test',
    }),
    lint: contributionLint(exemptions),
    test: contributionTest(),
  };
};
