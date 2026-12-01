import { createFromSource } from 'fumadocs-core/search/server';

import { docsSource } from '#src/shared/lib/docs-source.ts';

/**
 * The search index of every docs page, built once when the module loads.
 */
const SEARCH_SERVER = createFromSource(docsSource, {
  language: 'english',
});

/**
 * The exported search index, prerendered to a static file the search dialog downloads.
 */
export const loader = (): Promise<Response> => {
  return SEARCH_SERVER.staticGET();
};
