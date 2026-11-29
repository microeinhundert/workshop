import { Effect, Path } from 'effect';
import { Url } from 'effect/http';

/**
 * This package's root, relative to this module.
 */
const PACKAGE_ROOT = '../../..';

/**
 * The repository root, relative to this package's root.
 */
const REPOSITORY_ROOT = '../..';

/**
 * The Site package, relative to this package's root.
 */
const SITE_DIRECTORY = '../site';

/**
 * The absolute path of a file or folder of this package, given relative to the package root.
 */
export const packagePath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(PACKAGE_ROOT, import.meta.url));
  const root = yield* path.fromFileUrl(url);

  return path.resolve(root, relative);
});

/**
 * The absolute path of the repository root.
 */
export const repositoryPath = packagePath(REPOSITORY_ROOT);

/**
 * The absolute path of a file or folder of the Site package, given relative to the Site's root.
 */
export const sitePath = Effect.fnUntraced(function* (relative: string) {
  const path = yield* Path.Path;
  const site = yield* packagePath(SITE_DIRECTORY);

  return path.resolve(site, relative);
});
