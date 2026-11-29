import { Route } from '@effect/ui';

/**
 * The browser scripts and the stylesheet: the script that hydrates a page, and every other content-hashed chunk and the
 * stylesheet by file name (the wildcard, `*`, holds the rest of the path, dots included).
 */
export const AssetRoute = Route.union({
  File: Route.make('/assets/*'),
  Hydrate: Route.make('/assets/hydrate.js'),
});
