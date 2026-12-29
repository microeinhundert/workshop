import { builtPageMarkdownSuite } from '#tests/suites/built-page-markdown-suite.ts';
import { builtSiteSuite } from '#tests/suites/built-site-suite.ts';
import { discoverySuite } from '#tests/suites/discovery-suite.ts';
import { docsSourceSuite } from '#tests/suites/docs-source-suite.ts';
import { linksSuite } from '#tests/suites/links-suite.ts';
import { npmLinkSuite } from '#tests/suites/npm-link-suite.ts';
import { sharedGuidesSuite } from '#tests/suites/shared-guides-suite.ts';

/**
 * What a contribution gives the checks every docs contribution runs: the URLs its docs source must serve, and the
 * number of pages its Markdown for agents is checked over.
 */
export interface ContributionSuiteOptions {
  readonly expectedUrls: readonly string[];
  readonly minimumPages: number;
}

/**
 * Registers the generic checks of a contribution that drive no browser: the docs source, the shape its guides share
 * with every project's, and the suites of its built sub-site (`dist/pages`: the Markdown for agents, its pages, what
 * search engines and link previews read, and its links). A contribution's one test file for them calls this; what is
 * its own (its landing page, its pages' content, assertions against its code) stays in its other test files.
 *
 * The three suites that drive a browser over every page (`accessibilitySuite`, `copyMarkdownSuite`, `phoneWidthSuite`)
 * take most of a contribution's test run, so a contribution registers each in a test file of its own: Vitest runs test
 * files side by side and CI's shards split a package by test file, which spreads the three across runners.
 */
export const contributionSuite = ({ expectedUrls, minimumPages }: ContributionSuiteOptions) => {
  docsSourceSuite(expectedUrls);
  sharedGuidesSuite();
  builtPageMarkdownSuite(minimumPages);
  builtSiteSuite();
  npmLinkSuite();
  discoverySuite();
  linksSuite();
};
