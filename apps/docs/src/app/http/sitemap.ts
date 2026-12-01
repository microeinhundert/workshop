import { Array, pipe, String } from 'effect';

import { docsSource } from '#src/shared/lib/docs-source.ts';
import { sitemap } from '#src/shared/model/page-meta.ts';

/**
 * `sitemap.xml`: the landing page and every docs page, for search engines, prerendered to a static file.
 */
export const loader = (): Response => {
  const docsPaths = Array.map(docsSource.getPages(), (page) => {
    return pipe(page.url, String.slice(1));
  });

  return new Response(sitemap(['', ...docsPaths]), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
    },
  });
};
