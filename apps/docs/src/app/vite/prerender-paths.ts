import { Array } from 'effect';
import { createGetUrl, getSlugs } from 'fumadocs-core/source';

import { DOCS_ROUTE, markdownUrl } from '#src/shared/model/site-paths.ts';

/**
 * The URL of a docs page from its slugs.
 */
const DOCS_URL = createGetUrl(DOCS_ROUTE);

/**
 * The paths the build prerenders: the routes without parameters React Router knows (the landing page, the search
 * index, the sitemap and the files for agents), one docs page per MDX file of `content/docs/`, given by its path
 * relative to that folder, and the Markdown of each.
 */
export const prerenderPaths = (staticPaths: readonly string[], contentFiles: readonly string[]): readonly string[] => {
  const docsPaths = Array.map(contentFiles, (file) => {
    return DOCS_URL(getSlugs(file));
  });

  return [...staticPaths, ...docsPaths, ...Array.map(docsPaths, markdownUrl)];
};
