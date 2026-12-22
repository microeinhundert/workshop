import { type Meter, spend } from '@microeinhundert/harness-kit-shell-syntax';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Array, Effect, FileSystem, Option, Path, type PlatformError, Ref } from 'effect';

import { type Checkouts, inMainCheckout } from '#src/features/worktree/model/main-checkout-commands.ts';
import type { LineReadFailed } from '#src/features/worktree/model/main-checkout-failures.ts';
import { liesWithin } from '#src/shared/model/path-containment.ts';

/**
 * What placing a path reads: the checkouts, and what judging the line may still cost.
 */
export interface Placing {
  readonly checkouts: Checkouts;
  readonly meter: Meter;
  /**
   * The first failure that keeps the Policy from answering for all of the line: a path the file system could not
   * resolve, or a defect a reading stopped on. The rest of the line is judged all the same, and only a line nothing
   * refuses fails with it.
   */
  readonly unanswered: Ref.Ref<Option.Option<LineReadFailed | PlatformError.PlatformError>>;
}

/**
 * Notes a failure that keeps the Policy from answering for all of the line, unless one was noted before.
 */
export const noteUnanswered = ({ unanswered }: Placing, failure: LineReadFailed | PlatformError.PlatformError) => {
  return Ref.update(
    unanswered,
    Option.orElse(() => {
      return Option.some(failure);
    }),
  );
};

/**
 * What asking the file system for a path costs beside the path's own characters, in the units of a line's meter.
 */
const LOOKUP_COST = 10_000;

/**
 * A path with its symbolic links resolved, as git names the checkouts; the path itself where it does not exist, since a
 * command may still create it. Any other failure stays one: the path may be there, and lead anywhere.
 */
export const realPathOf = Effect.fnUntraced(function* (path: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.realPath(path).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(path);
    }),
  );
});

/**
 * A path of a line, resolved as {@link realPathOf} does; the path itself where the file system fails to: a folder on
 * the way cannot be read, links go round, a file stands where a folder would, a name is longer than one may be. Whether
 * such a path leads into the main checkout cannot be told from here, not even that nothing can enter it, since the line
 * may open it first (`chmod`). The failure is noted, not lost: what else the line does is judged, and a line that does
 * nothing else is left to the Policy's fail mode (`lineDecision`).
 */
const judgedPath = (placing: Placing, path: string) => {
  return realPathOf(path).pipe(
    Effect.catchTag('PlatformError', (error) => {
      return Effect.logDebug('main_checkout_path_unresolved').pipe(
        Effect.annotateLogs({
          problem: causeProblem(error),
        }),
        Effect.andThen(noteUnanswered(placing, error)),
        Effect.as(path),
      );
    }),
  );
};

/**
 * A folder, resolved, where it lies in the main checkout's own files; none once judging the line reached a bound.
 */
export const inMainCheckoutAt = Effect.fnUntraced(function* (placing: Placing, folder: string) {
  const { checkouts, meter } = placing;
  const path = yield* Path.Path;

  if (!spend(meter, LOOKUP_COST + folder.length, 'judging')) {
    return Option.none<string>();
  }

  const real = yield* judgedPath(placing, folder);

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
