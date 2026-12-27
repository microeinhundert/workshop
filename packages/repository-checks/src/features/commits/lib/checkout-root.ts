import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, FileSystem, Option, Path, type PlatformError } from 'effect';

/**
 * The nearest folder at or above a folder that holds a `.git` entry, so the top of the checkout it lies in: the entry
 * is a folder in a clone and a file in a worktree.
 */
const checkoutTop = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<Option.Option<string>, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const isTop = yield* fileSystem.exists(path.join(folder, '.git'));
  const parent = path.dirname(folder);

  if (isTop) {
    return Option.some(folder);
  }

  if (parent === folder) {
    return Option.none();
  }

  return yield* checkoutTop(parent);
});

/**
 * The repository root of the checkout a folder lies in. The search never leaves the checkout: an agent's worktree lies
 * inside the main checkout, whose folders would otherwise be taken for the scopes where the worktree's own manifest
 * cannot be read.
 */
export const checkoutRoot = Effect.fn('checkoutRoot')(function* (from: string) {
  const path = yield* Path.Path;
  const folder = path.resolve(from);
  const top = yield* checkoutTop(folder);

  return yield* workspaceRoot(folder, Option.getOrUndefined(top));
});
