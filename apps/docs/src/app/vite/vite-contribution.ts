import { type Exemptions, HOUSE_COVERAGE, houseLint, houseTest, suitesApart, type TestSettings } from '@microeinhundert/oxlint-config/package-config';
import type { UserConfig } from 'vite-plus';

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
   * Vite's mode: a test run (`test`) needs the contribution, not the routing, so React Router's plugin stays out of it.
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
 * What every test run of a contribution shares: its suites start once the
 * shell's global setup has written the pages its build generates.
 */
const CONTRIBUTION_TEST: TestSettings = {
  // The pages (`*.tsx`) are checked in the prerendered build instead; `src/app/generate-pages.ts`
  // only runs the page generator on Node's file system, as `npm run build` does before
  // the build reads the content, and the suites run the generator itself.
  coverage: {
    ...HOUSE_COVERAGE,
    exclude: ['src/app/generate-pages.ts'],
  },
  // Vitest's module cache keys a module by its own text, but fumadocs-mdx compiles the contribution's
  // collection into the list of the content's files, and a page's MDX with the `examples/` files its
  // `<include>` embeds: a page the build generated since would stay missing from a cached list, and
  // an edited example from a cached page (docs/conventions/tests.md#the-module-cache).
  fsModuleCache: false,
  // The suites read the generated pages of `content/docs/` as the build does, so the setup writes them first.
  globalSetup: [`${import.meta.dirname}/generated-pages-setup.ts`],
  // A suite of the built site first hashes every file the site is built from, in a hook: under 2 s
  // alone, but under the root check's load longer than the 10 s Vitest gives a hook.
  hookTimeout: 30_000,
  // The tests of `examples/` are shown on the pages as a reader writes them, without a timeout of their own, and one
  // that runs a hook loads its configuration first: under the root check's load that took longer than Vitest's 5 s.
  testTimeout: 30_000,
};

/**
 * The whole Vite configuration of a docs contribution, from its folder alone: the site's plugins and base
 * (`docsSiteConfig`), the lint of the house preset with the exemptions its layout needs and its own, and the test run
 * with the shell's page generator. The contribution's `vite.config.ts` keeps only what is its own.
 */
export const docsContributionConfig = ({ directory, exemptions = [], mode, profile }: DocsContributionOptions): UserConfig => {
  return {
    ...docsSiteConfig({
      directory,
      framework: mode !== 'test',
      profile,
    }),
    lint: houseLint([...LAYOUT_EXEMPTIONS, ...exemptions]),
    test: houseTest({
      ...CONTRIBUTION_TEST,
      include: ['tests/**/*.test.ts', 'examples/**/*.test.ts'],
    }),
  };
};

/**
 * The configuration of `npm run test:every-page` (a contribution's `every-page.config.ts`): the suites that open every
 * page of the built site in a browser alone, with the site's plugins and the settings of the usual run.
 */
export const everyPageConfig = ({ directory, profile }: Pick<DocsContributionOptions, 'directory' | 'profile'>): UserConfig => {
  return {
    ...docsSiteConfig({
      directory,
      framework: false,
      profile,
    }),
    test: suitesApart('every-page', CONTRIBUTION_TEST),
  };
};
