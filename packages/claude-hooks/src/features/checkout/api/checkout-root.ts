import { Effect, FileSystem, Option, Path, type PlatformError } from 'effect';

/**
 * The top level of the checkout that contains `directory`: the nearest folder at or above it with a `.git` entry, a
 * folder in a main checkout and a file in a worktree. None when no folder above it is a checkout.
 */
export const checkoutRoot: (directory: string) => Effect.Effect<Option.Option<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const current = path.resolve(directory);
  const parent = path.dirname(current);
  const exists = yield* fileSystem.exists(path.join(current, '.git'));

  if (exists) {
    return Option.some(current);
  }

  if (parent === current) {
    return Option.none<string>();
  }

  return yield* checkoutRoot(parent);
});
