/**
 * The route below a sub-site's base under which every page of `content/docs/` is served.
 */
export const DOCS_ROUTE = '/docs';

/**
 * The path, relative to a sub-site's base, of the search index the build exports for the browser to search.
 */
export const SEARCH_INDEX_PATH = 'api/search';

/**
 * The path, relative to a sub-site's base, of the image a link preview of any page shows.
 */
export const SOCIAL_CARD_PATH = 'social-card.png';

/**
 * The width of the social card in pixels: with its height, the 1.91:1 that Open Graph and large cards show uncropped.
 */
export const SOCIAL_CARD_WIDTH = 1200;

/**
 * The height of the social card in pixels.
 */
export const SOCIAL_CARD_HEIGHT = 630;

/**
 * The path, below a sub-site's base, that the Markdown file of a docs page is served at, for agents
 * and the "Copy Markdown" button: `/docs/guides/testing.md` at `/markdown/docs/guides/testing.md`.
 */
export const markdownRoute = (file: string) => {
  return `/markdown${file}`;
};

/**
 * The path, below a sub-site's base, of the Markdown of the docs page at the given URL.
 */
export const markdownUrl = (pageUrl: string) => {
  return markdownRoute(`${pageUrl}.md`);
};
