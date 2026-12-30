import { type Exemptions, HOUSE_COVERAGE, houseLint, houseTest } from '@microeinhundert/oxlint-config/package-config';
import type { UserConfig } from 'vite-plus';
import { configDefaults } from 'vite-plus/test/config';

import { docsSiteConfig } from '#src/app/vite/vite-site.ts';
import type { DocsProfile } from '#src/shared/model/contribution.ts';

/**
 * What a contribution's `vite.config.ts` gives the shell: its docs app's folder, its profile,
 * the Vite mode it runs in, and the exemptions from the house rules that are its own.
 */
interface DocsContributionOptions {
  readonly directory: string;
  /**
   * Where a house rule does not apply in the contribution beyond its layout, each with its reason.
   */
  readonly exemptions?: Exemptions;
  /**
   * Vite's mode: a test run needs the contribution, not the routing, so React Router's plugin stays out of `test` and
   * of `every-page`, the mode in which `npm run test:every-page` runs the suites that open every page.
   */
  readonly mode: string;
  /**
   * What the project says of its docs, the profile its `react-router.config.ts`
   * gives too: the pages read the release they describe from the package it names.
   */
  readonly profile: DocsProfile;
}

/**
 * Where a house rule does not apply in every docs contribution by its layout, with its reason.
 */
const LAYOUT_EXEMPTIONS: Exemptions = [
  {
    // The guides embed the files of `examples/` as their code examples, which the type check
    // covers and the suites may run: each is a configuration as a reader writes one, beside the
    // files it names, so they keep the folders the guides show rather than the package's layout.
    files: ['examples/**'],
    rules: {
      'house/package-layout': 'off',
    },
  },
  {
    // An example is copied into a reader's own configuration, which owes the reader no
    // Effect module: the native `.filter`, `.join` or `.includes` reads as the reader writes
    // it, and Effect's `Array` would add an import the example does not need to show.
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
];

/**
 * The mode of the test run that opens every page of the built site in a browser.
 */
const EVERY_PAGE_MODE = 'every-page';

/**
 * The suites that open every page of the built site in a browser. They take minutes where
 * the others take seconds, so they run in a mode of their own and no other run holds them.
 */
const EVERY_PAGE_SUITES = 'tests/**/*.every-page.test.ts';

/**
 * The usual test run of a contribution: the suites of its `tests/` and the tests of its `examples/`, as a reader's
 * project would run them, after the shell's global setup has written the pages its build generates.
 */
const CONTRIBUTION_TEST = houseTest({
  // The pages (`*.tsx`) are checked in the prerendered build instead; `src/app/generate-pages.ts`
  // only runs the page generator on Node's file system, as `npm run build` does before
  // the build reads the content, and the suites run the generator itself.
  coverage: {
    ...HOUSE_COVERAGE,
    exclude: ['src/app/generate-pages.ts'],
  },
  exclude: [...configDefaults.exclude, EVERY_PAGE_SUITES],
  // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles the contribution's
  // collection into the list of the content's files, and a page's MDX with the `examples/` files its
  // `<include>` embeds: a page the build generated since would stay missing from a cached list, and
  // an edited example from a cached page (docs/conventions/tests.md#the-module-cache).
  fsModuleCache: false,
  // The suites read the generated pages of `content/docs/` as the build does, so the setup writes them first.
  globalSetup: [`${import.meta.dirname}/generated-pages-setup.ts`],
  include: ['tests/**/*.test.ts', 'examples/**/*.test.ts'],
  // The tests of `examples/` are shown on the pages as a reader writes them, without a timeout of their own, and one
  // that runs a hook loads its configuration first: under the root check's load that took longer than Vitest's 5 s.
  testTimeout: 30_000,
});

/**
 * The test run in the mode {@link EVERY_PAGE_MODE}: the usual one, with {@link EVERY_PAGE_SUITES} alone.
 */
const EVERY_PAGE_TEST = {
  ...CONTRIBUTION_TEST,
  exclude: configDefaults.exclude,
  include: [EVERY_PAGE_SUITES],
};

/**
 * The whole Vite configuration of a docs contribution, from its folder alone: the site's plugins and base
 * (`docsSiteConfig`), the lint of the house preset with the exemptions its layout needs and its own, and the test run
 * with the shell's page generator. The contribution's `vite.config.ts` keeps only what is its own.
 */
export const docsContributionConfig = ({ directory, exemptions = [], mode, profile }: DocsContributionOptions): UserConfig => {
  const isEveryPage = mode === EVERY_PAGE_MODE;

  return {
    ...docsSiteConfig({
      directory,
      framework: mode !== 'test' && !isEveryPage,
      profile,
    }),
    lint: houseLint([...LAYOUT_EXEMPTIONS, ...exemptions]),
    test: isEveryPage ? EVERY_PAGE_TEST : CONTRIBUTION_TEST,
  };
};
