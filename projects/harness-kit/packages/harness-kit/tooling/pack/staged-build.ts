import { Effect, FileSystem, String } from 'effect';

/**
 * The suffix of the sibling folder a build writes into before it replaces its target.
 */
const STAGING_SUFFIX = '.next';

/**
 * The suffix of the sibling folder the previous build moves to while the new one takes its place.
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
  const previous = String.concat(target, PREVIOUS_SUFFIX);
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
 * Runs a build into a sibling folder of its target (`<target>.next`) and, only once the build has succeeded, puts that
 * folder in the target's place, so the target holds the previous build, whole, for as long as the new one is being
 * written: the repository's hooks run the bundled bin from `dist/` and the docs read `dist/reference.json`, both of
 * which an emptied `dist/` would cut off. A build that fails leaves the target as it was and removes what it wrote; what
 * an interrupted earlier build left beside the target goes before this one starts.
 */
export const buildInStaging = Effect.fn('buildInStaging')(function* <Failure, Services>(target: string, build: (staging: string) => Effect.Effect<void, Failure, Services>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const staging = String.concat(target, STAGING_SUFFIX);

  yield* removeFolder(staging);
  yield* removeFolder(String.concat(target, PREVIOUS_SUFFIX));
  yield* fileSystem.makeDirectory(staging, {
    recursive: true,
  });
  yield* build(staging).pipe(
    Effect.onError(() => {
      return Effect.ignore(removeFolder(staging));
    }),
  );
  yield* swapIn(staging, target);
});
