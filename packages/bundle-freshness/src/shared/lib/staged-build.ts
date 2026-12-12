import { Effect, FileSystem, Path, Predicate, String } from 'effect';

import { HeldLockCheck } from '#src/shared/lib/build-lock-owner.ts';

/**
 * The prefix of the folder, beside the target, that a build writes into before it replaces the target; the rest of its
 * name is unique to the build, so that builds that run at once never remove one another's folder.
 */
const STAGING_PREFIX = '.next-';

/**
 * The suffix of the folder the previous build moves to while the new one takes its place, added to the staging folder's
 * unique name.
 */
const PREVIOUS_SUFFIX = '.previous';

/**
 * Removes a folder and everything in it, and succeeds where there is none.
 */
const removeFolder = Effect.fn('removeFolder')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.remove(folder, {
    force: true,
    recursive: true,
  });
});

/**
 * Puts the finished build in the target's place: the previous build moves aside, the new one takes its name, and the
 * previous one goes, so the target is missing only between the two renames. The swap runs uninterruptibly, so a Ctrl-C
 * or a SIGTERM waits until the target is back, and a second rename that fails moves the previous build back.
 */
const swapIn = Effect.fn('swapIn')(function* (staging: string, target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const previous = String.concat(staging, PREVIOUS_SUFFIX);
  const built = yield* fileSystem.exists(target);

  if (built) {
    yield* fileSystem.rename(target, previous);
  }

  yield* fileSystem.rename(staging, target).pipe(
    Effect.tapError(() => {
      if (!built) {
        return Effect.void;
      }

      return fileSystem.rename(previous, target);
    }),
  );
  yield* removeFolder(previous);
}, Effect.uninterruptible);

/**
 * What a kit adds to the swap of its build: a step that runs between the check of the lock and the swap, with the
 * finished build's folder and the target, while the previous build is still whole.
 */
export interface StagedBuildOptions<Failure, Services> {
  readonly beforeSwap?: (staging: string, target: string) => Effect.Effect<void, Failure, Services>;
}

/**
 * Runs a build into a sibling folder of its target (`<target>.next-<unique>`) and, only once the build has succeeded,
 * puts that folder in the target's place, so the target holds the previous build, whole, for as long as the new one is
 * being written: the repository's hooks run a bundled bin from `dist/` and the docs read what a build writes there,
 * both of which an emptied `dist/` would cut off. A build that fails or is interrupted, or a swap that fails, leaves
 * the target as it was and removes what it wrote (the staging folder is scoped); only a build killed outright leaves
 * its folder behind (ignored by git). A build that runs under the build lock checks, just before the swap, that the
 * lock is still its own (`HeldLockCheck`) and fails, swapping nothing, where it is not; no other run moves a lock whose
 * owner lives, so the swap itself needs no further check. The kit's `beforeSwap` runs after that check and before the
 * swap, where a failure swaps nothing.
 */
export const buildInStaging = Effect.fn('buildInStaging')(function* <Failure, Services, SwapFailure = never, SwapServices = never>(
  target: string,
  build: (staging: string) => Effect.Effect<void, Failure, Services>,
  options?: StagedBuildOptions<SwapFailure, SwapServices>,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.scoped(
    Effect.gen(function* () {
      const staging = yield* fileSystem.makeTempDirectoryScoped({
        directory: path.dirname(target),
        prefix: String.concat(path.basename(target), STAGING_PREFIX),
      });

      yield* build(staging);

      // Just before the swap: a build that lost its lock fails here and leaves `dist/` to the run that holds it now.
      const heldLockCheck = yield* HeldLockCheck;

      yield* heldLockCheck;
      // Before the swap and outside it, while the previous build is still whole: a failure here swaps nothing.

      if (Predicate.isNotUndefined(options?.beforeSwap)) {
        yield* options.beforeSwap(staging, target);
      }

      yield* swapIn(staging, target);
    }),
  );
});
