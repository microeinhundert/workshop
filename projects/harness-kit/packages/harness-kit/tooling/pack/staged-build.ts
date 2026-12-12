import { ageOf } from '@microeinhundert/bundle-freshness/shared/lib/build-lock-guard.ts';
import { HeldLockCheck } from '@microeinhundert/bundle-freshness/shared/lib/build-lock-owner.ts';
import { Array, Clock, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { RETIRED_CHUNKS_SUFFIX } from '#src/app/bundle-resolution.ts';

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
 * The ending of the bundle's chunks.
 */
const CHUNK_ENDING = '.mjs';

/**
 * How long a chunk of a replaced build stays retired beside the target: well past the longest a hook runs (Claude Code
 * gives one ten minutes unless its entry says otherwise), so that a bin that started on that build finds every chunk it
 * loads late, and short enough that the chunks of a day of rebuilds do not pile up.
 */
export const RETIREMENT = Duration.hours(1);

/**
 * Removes the chunks of the folder of retired chunks that retired longer than {@link RETIREMENT} ago, and succeeds
 * where there is no such folder.
 */
const dropExpiredChunks = Effect.fn('dropExpiredChunks')(function* (retired: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const kept = yield* fileSystem.readDirectory(retired).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed([]);
    }),
  );

  yield* Effect.forEach(
    kept,
    (name) => {
      const chunk = path.join(retired, name);

      return Effect.flatMap(ageOf(chunk), (age) => {
        if (Option.isSome(age) && Duration.isGreaterThan(age.value, RETIREMENT)) {
          return fileSystem.remove(chunk, {
            force: true,
          });
        }

        return Effect.void;
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Keeps a chunk of the build in the target in the folder of retired chunks, as a hard link of its file whose time of
 * writing is set to now, which its age is counted from; one of the same name retired before is replaced, so a chunk
 * that comes back and goes again is kept anew.
 */
const retireChunk = Effect.fn('retireChunk')(function* (target: string, retired: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const now = yield* Clock.currentTimeMillis;
  const chunk = path.join(retired, name);

  yield* fileSystem.remove(chunk, {
    force: true,
  });
  yield* fileSystem.link(path.join(target, name), chunk);
  // In seconds, as Node's `utimes` reads a number.
  yield* fileSystem.utimes(chunk, now / 1000, now / 1000);
});

/**
 * Keeps the chunks of the build in the target that the finished build lacks in the folder of retired chunks beside it
 * (`<target>.retired/`), after removing those retired longer than {@link RETIREMENT} ago: the bin loads most chunks on
 * demand, and a bin that started on the previous build and loads one after the swap finds it there
 * (`retiredChunkLoading`, #1357). The expired chunks go first, so a chunk retired now is never among them. Entries keep
 * their names from build to build and never retire, and a build that replaces no chunk, or no build, makes no folder.
 */
const retireChunks = Effect.fn('retireChunks')(function* (staging: string, target: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const retired = String.concat(target, RETIRED_CHUNKS_SUFFIX);
  const built = yield* fileSystem.readDirectory(staging);

  const previous = yield* fileSystem.readDirectory(target).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed([]);
    }),
  );

  const replaced = pipe(previous, Array.difference(built), Array.filter(String.endsWith(CHUNK_ENDING)));

  yield* dropExpiredChunks(retired);

  if (Array.isReadonlyArrayEmpty(replaced)) {
    return;
  }

  yield* fileSystem.makeDirectory(retired, {
    recursive: true,
  });
  yield* Effect.forEach(
    replaced,
    (name) => {
      return retireChunk(target, retired, name);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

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
 * Runs a build into a sibling folder of its target (`<target>.next-<unique>`) and, only once the build has succeeded,
 * puts that folder in the target's place, so the target holds the previous build, whole, for as long as the new one is
 * being written: the repository's hooks run the bundled bin from `dist/` and the docs read `dist/reference.json`, both
 * of which an emptied `dist/` would cut off. A build that fails or is interrupted, or a swap that fails, leaves the
 * target as it was and removes what it wrote (the staging folder is scoped); only a build killed outright leaves its
 * folder behind (ignored by git). A build that runs under the build lock checks, just before the swap, that the lock is
 * still its own (`HeldLockCheck`) and fails, swapping nothing, where it is not; no other run moves a lock whose owner
 * lives, so the swap itself needs no further check. Between that check and the swap, the chunks of the previous build
 * that the new one lacks retire beside the target (`retireChunks`), for a bin that still runs on the previous build.
 */
export const buildInStaging = Effect.fn('buildInStaging')(function* <Failure, Services>(target: string, build: (staging: string) => Effect.Effect<void, Failure, Services>) {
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
      yield* retireChunks(staging, target);
      yield* swapIn(staging, target);
    }),
  );
});
