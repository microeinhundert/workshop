import { Effect, Path } from 'effect';

/**
 * This package's root, relative to this module.
 */
const PACKAGE_ROOT = '..';

/**
 * The Site package, relative to this package's root.
 */
const SITE_DIRECTORY = '../site';

/**
 * The absolute path of a file or folder of this package, given relative to the package root.
 */
export const packagePath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const root = yield* path.fromFileUrl(new URL(PACKAGE_ROOT, import.meta.url));

  return path.resolve(root, relative);
});

/**
 * The absolute path of a file or folder of the Site package, given relative to the Site's root.
 */
export const sitePath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const site = yield* packagePath(SITE_DIRECTORY);

  return path.resolve(site, relative);
});
