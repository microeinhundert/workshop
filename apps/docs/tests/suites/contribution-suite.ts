import { describe } from '@effect/vitest';

import { accessibilitySuite } from '#tests/suites/accessibility-suite.ts';
import { builtSiteSuite } from '#tests/suites/built-site-suite.ts';
import { copyMarkdownSuite } from '#tests/suites/copy-markdown-suite.ts';
import { docsLlmsSuite } from '#tests/suites/docs-llms-suite.ts';
import { docsSourceSuite } from '#tests/suites/docs-source-suite.ts';
import { findableSuite } from '#tests/suites/findable-suite.ts';
import { linksSuite } from '#tests/suites/links-suite.ts';
import { phoneWidthSuite } from '#tests/suites/phone-width-suite.ts';

/**
 * What a contribution gives the checks every docs contribution runs: the URLs its docs source must serve, and the
 * number of pages its Markdown for agents is checked over (the docs source has more).
 */
export interface ContributionSuiteOptions {
  readonly expectedUrls: readonly string[];
  readonly minimumPages: number;
}

/**
 * Registers every generic check of a contribution: the docs source, the Markdown for agents, and the suites of its
 * built sub-site (`dist/pages`: its pages, what search engines and link previews read, accessibility, links, phone
 * width and the Markdown copy). A contribution's one test file for them calls this; what is its own (its landing page,
 * its pages' content, assertions against its code) stays in its other test files.
 */
export const contributionSuite = ({ expectedUrls, minimumPages }: ContributionSuiteOptions) => {
  docsSourceSuite(expectedUrls);
  docsLlmsSuite(minimumPages);
  builtSiteSuite();
  findableSuite();
  linksSuite();

  // The three suites that drive a browser over every page spend most of their time waiting (a page to load, a button to
  // hydrate), one at a time they took over two minutes of the package's test run; side by side they take as long as the
  // slowest. Each has its own server and browser, and the copy suite its own context, so they share nothing.
  describe.concurrent('The built site in browsers', () => {
    accessibilitySuite();
    copyMarkdownSuite();
    phoneWidthSuite();
  });
};
