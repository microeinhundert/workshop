import { defineDocs } from 'fumadocs-mdx/macro';
import { createElement } from 'react';

import { DOCS_POSTPROCESS, docsMdxOptions } from '#src/app/vite/mdx-options.ts';
import type { DocsContribution } from '#src/shared/model/contribution.ts';
import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';
import { PROFILE } from '#tests/fixtures/projects/fixture/apps/docs/src/shared/model/profile.ts';

/**
 * The fixture's pages: the macro reads `dir` from the source text, relative to the root of the shell's test run.
 */
const docs = defineDocs({
  dir: 'tests/fixtures/projects/fixture/apps/docs/content/docs',
  docs: {
    async: true,
    mdxOptions: docsMdxOptions((plugins) => {
      return plugins;
    }),
    postprocess: DOCS_POSTPROCESS,
  },
});

/**
 * The contribution the shell's own tests build with: a landing page with a demo and a way through two pages.
 */
const CONTRIBUTION: DocsContribution = {
  ...PROFILE,
  docs,
  landing: {
    demo: () => {
      return createElement('p', null, 'The fixture ran.');
    },
    moreLinks: [],
    paths: [
      {
        anchor: 'start',
        lead: 'Two pages.',
        pages: [
          {
            description: 'Run the fixture.',
            title: 'First steps',
            to: `${DOCS_ROUTE}/guides/first-steps`,
          },
        ],
        title: 'Start',
      },
    ],
    pitch: PROFILE.description,
    primaryAction: {
      label: 'First steps',
      to: `${DOCS_ROUTE}/guides/first-steps`,
    },
  },
  mdxComponents: {},
  socialCard: {
    alt: 'Fixture: a project for the docs shell tests',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#123456"/><text x="96" y="200" font-size="96" fill="#ffffff">Fixture</text></svg>',
  },
};

export default CONTRIBUTION;
