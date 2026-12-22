import { type Meter, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, FileSystem, Function, Option, Path } from 'effect';

import { type Checkouts, inMainCheckout } from '#src/features/worktree/model/main-checkout-commands.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * What placing a path reads: the checkouts, and what judging the line may still cost.
 */
export interface Placing {
  readonly checkouts: Checkouts;
  readonly meter: Meter;
}

/**
 * What asking the file system for a path costs beside the path's own characters, in the units of a line's meter.
 */
const LOOKUP_COST = 10_000;

/**
 * A path with its symbolic links resolved, as git names the checkouts; the path itself where it cannot be resolved: it
 * does not exist, a file stands where a folder would, it cannot be read, or no file system holds it (a name past 255
 * characters, which Node reports as an unknown error, or a NUL byte, which it refuses). A command may still create or
 * name it, and one path that resolves nowhere may not keep the others from being judged.
 */
export const realPathOf = Effect.fnUntraced(function* (path: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const unresolved = Function.constant(Effect.succeed(path));

  return yield* fileSystem.realPath(path).pipe(
    Effect.catchReasons('PlatformError', {
      BadArgument: unresolved,
      BadResource: unresolved,
      NotFound: unresolved,
      PermissionDenied: unresolved,
      Unknown: unresolved,
    }),
  );
});

/**
 * A folder, resolved, where it lies in the main checkout's own files; none once judging the line reached a bound.
 */
export const inMainCheckoutAt = Effect.fnUntraced(function* ({ checkouts, meter }: Placing, folder: string) {
  const path = yield* Path.Path;

  if (!spend(meter, LOOKUP_COST + folder.length, 'judging')) {
    return Option.none<string>();
  }

  const real = yield* realPathOf(folder);

  return Option.liftPredicate(real, (resolved) => {
    return inMainCheckout(path, resolved, checkouts);
  });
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
 * {@link sharedFolders}; none once judging the line reached a bound.
 */
export const ownFileAt = Effect.fnUntraced(function* (placing: Placing, file: string) {
  const path = yield* Path.Path;
  const inside = yield* inMainCheckoutAt(placing, file);

  return Option.filter(inside, (resolved) => {
    return !Array.some(sharedFolders(path, placing.checkouts), (shared) => {
      return liesWithin(path, resolved, shared);
    });
  });
});
