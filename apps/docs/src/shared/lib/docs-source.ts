import { loader } from 'fumadocs-core/source';
import { CONTRIBUTION } from 'virtual:docs-site';

import { DOCS_ROUTE } from '#src/shared/model/site-paths.ts';

/**
 * The page tree and the pages of the docs, each with its URL under the docs route: the MDX pages of the project's
 * `content/docs/`, which its contribution compiles with fumadocs-mdx; a page's content loads lazily, when it is first
 * rendered.
 */
export const docsSource = loader({
  baseUrl: DOCS_ROUTE,
  source: CONTRIBUTION.docs.toFumadocsSource(),
});
