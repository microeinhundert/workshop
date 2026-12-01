import { index, route, type RouteConfig } from '@react-router/dev/routes';

import { SEARCH_INDEX_PATH } from '#src/shared/model/docs-site.ts';
import { SOCIAL_CARD_PATH } from '#src/shared/model/social-card.ts';

/**
 * The routes of the site, by module path relative to `src/app/`: the landing page, the docs pages, the exported search
 * index, the sitemap, the social card, the files for agents (`llms.txt`, `llms-full.txt` and each page's Markdown)
 * and the page for any other path.
 */
const ROUTES: RouteConfig = [
  index('../pages/home-page/home-page.tsx'),
  route('docs/*', '../pages/docs/docs-page/docs-page.tsx'),
  route(SEARCH_INDEX_PATH, 'http/search-index.ts'),
  route('sitemap.xml', 'http/sitemap.ts'),
  route(SOCIAL_CARD_PATH, 'http/social-card.ts'),
  route('llms.txt', 'http/llms-index.ts'),
  route('llms-full.txt', 'http/llms-full.ts'),
  route('markdown/*', 'http/page-markdown.ts'),
  route('*', '../pages/not-found-page/not-found-page.tsx'),
];

export default ROUTES;
