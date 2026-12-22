import { Array, Effect, FileSystem, Function, Option, Path } from 'effect';

import { type Checkouts, inMainCheckout } from '#src/features/worktree/model/main-checkout-commands.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * The folder or file with its symbolic links resolved, as git names the checkouts; itself where it does not exist.
 */
export const realFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.realPath(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(folder);
    }),
  );
});

/**
 * A folder, resolved, where it lies in the main checkout's own files.
 */
export const inMainCheckoutAt = Effect.fnUntraced(function* (checkouts: Checkouts, folder: string) {
  const path = yield* Path.Path;
  const real = yield* realFolder(folder);

  return Option.liftPredicate(real, (resolved) => {
    return inMainCheckout(path, resolved, checkouts);
  });
});

/**
 * A path a command names with its symbolic links resolved; the path itself where it cannot be resolved (it does not
 * exist, a file stands where a folder would, or it cannot be read), since a command may still create or name it.
 */
const resolvedFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const unresolved = Function.constant(Effect.succeed(file));

  return yield* fileSystem.realPath(file).pipe(
    Effect.catchReasons('PlatformError', {
      BadResource: unresolved,
      NotFound: unresolved,
      PermissionDenied: unresolved,
    }),
  );
});

/**
 * The folders inside the main checkout that are not its own files to a path a command names: its git dir, which a
 * worktree shares (its objects, its refs and the worktrees' own git dirs), and the folder that holds the calling
 * worktree (`.claude/worktrees/`), where a new worktree is added, unless that is the main checkout's root.
 */
const sharedFolders = (path: Path.Path, { mainRoot, worktree }: Checkouts) => {
  const holder = path.dirname(worktree);

  const gitDir = path.join(mainRoot, '.git');

  if (holder === mainRoot) {
    return [gitDir];
  }

  return [gitDir, holder];
};

/**
 * A path a command names, resolved, where it lies in the main checkout's own files, outside its
 * {@link sharedFolders}.
 */
export const ownFileAt = Effect.fnUntraced(function* (checkouts: Checkouts, file: string) {
  const path = yield* Path.Path;
  const real = yield* resolvedFile(file);

  return Option.liftPredicate(real, (resolved) => {
    return (
      inMainCheckout(path, resolved, checkouts) &&
      !Array.some(sharedFolders(path, checkouts), (shared) => {
        return liesWithin(path, resolved, shared);
      })
    );
  });
});
