import { ageOf, buildInStaging } from '@microeinhundert/bundle-freshness';
import { Array, Clock, Duration, Effect, FileSystem, Option, Path, pipe, String } from 'effect';

import { RETIRED_CHUNKS_SUFFIX } from '#src/app/bundle-resolution.ts';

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
 *
 * Loading every chunk at the start would undo the gain of loading on demand, and versioned folders behind a link named
 * `dist` would break `npm pack` and turbo's cache, which keep the link and not what it points at. What stays open is a
 * swap in the first milliseconds of a hook, before its configuration has loaded the kit's entries by their fixed names:
 * the hook then fails with a message that names the rebuild.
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
 * Runs a build into a sibling folder of its target and swaps it in once it has passed and the build still holds its
 * lock (`buildInStaging` of `@microeinhundert/bundle-freshness`); between that check and the swap, the chunks of the
 * previous build that the new one lacks retire beside the target (`retireChunks`), for a bin that still runs on the
 * previous build.
 */
export const buildKitInStaging = Effect.fn('buildKitInStaging')(function* <Failure, Services>(target: string, build: (staging: string) => Effect.Effect<void, Failure, Services>) {
  yield* buildInStaging(target, build, {
    beforeSwap: retireChunks,
  });
});
