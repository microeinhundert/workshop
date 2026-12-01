import { loader } from 'fumadocs-core/source';
import { defineDocs } from 'fumadocs-mdx/macro';

import { DOCS_ROUTE } from '#src/shared/model/docs-site.ts';

/**
 * The MDX pages of `content/docs/`, compiled by fumadocs-mdx when the build reaches this module; a page's content loads
 * lazily, when it is first rendered.
 */
export const docs = defineDocs({
  dir: 'content/docs',
  docs: {
    async: true,
  },
});

/**
 * The page tree and the pages of the docs, each with its URL under the docs route.
 */
export const docsSource = loader({
  baseUrl: DOCS_ROUTE,
  source: docs.toFumadocsSource(),
});
