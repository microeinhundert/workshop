/**
 * The name the site shows in its navigation bar and page titles.
 */
export const DOCS_TITLE = 'harness-kit';

/**
 * The path every URL of the site starts with: GitHub Pages serves a repository's site under the repository's name.
 */
export const SITE_BASE = '/flux-person-compose-studio/';

/**
 * The repository the kit and its documentation live in, linked from the navigation bar.
 */
export const REPOSITORY_URL = 'https://github.com/microeinhundert/flux-person-compose-studio';

/**
 * The route below the site's base under which every page of `content/docs/` is served.
 */
export const DOCS_ROUTE = '/docs';

/**
 * The path, relative to the site's base, of the search index the build exports for the browser to search.
 */
export const SEARCH_INDEX_PATH = 'api/search';

/**
 * The absolute URL GitHub Pages serves the site at, which a page's canonical URL, its Open Graph tags, the sitemap and
 * the files for agents start with.
 */
export const SITE_URL = `https://microeinhundert.github.io${SITE_BASE}`;

/**
 * The route below the site's base under which the Markdown of every docs page is served, for agents and the "Copy
 * Markdown" button: `/docs/guides/testing` at `/markdown/docs/guides/testing.md`.
 */
export const MARKDOWN_ROUTE = '/markdown';

/**
 * The path, below the site's base, of the Markdown of the docs page at the given URL.
 */
export const markdownUrl = (pageUrl: string) => {
  return `${MARKDOWN_ROUTE}${pageUrl}.md`;
};
