import { loader } from '#src/app/http/sitemap.ts';

/**
 * The loader of the sitemap route under a name of its own, since every route module exports
 * `loader` and the `testing` entry cannot hand them all out by that name.
 */
export const sitemapLoader = (): Response => {
  return loader();
};
