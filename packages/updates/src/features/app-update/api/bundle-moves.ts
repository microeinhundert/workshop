import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Option, Path, String } from 'effect';

import type { HandOverPlaces } from '#src/features/app-update/api/hand-over-record.ts';

/**
 * The path of an app or a folder without any link on the way, as the Mac lists the processes that run from it, or the
 * path itself where nothing is there any more.
 */
export const plainPath = Effect.fnUntraced(function* (place: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const plain = yield* absentWhenMissing(fileSystem.realPath(place));

  return Option.getOrElse(plain, Function.constant(place));
});

/**
 * Whether an app lies in a folder, at whatever depth.
 */
export const isWithin = Effect.fnUntraced(function* (bundle: string, folder: string) {
  const path = yield* Path.Path;
  const app = yield* plainPath(bundle);
  const outer = yield* plainPath(folder);

  return String.startsWith(app, String.concat(outer, path.sep));
});

/**
 * Which of the apps of a change are where they may be.
 */
export const appsAt = Effect.fnUntraced(function* ({ aside, bundle, staged }: HandOverPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* Effect.all(
    {
      hasAside: fileSystem.exists(aside),
      hasPlace: fileSystem.exists(bundle),
      hasStaged: fileSystem.exists(staged),
    },
    {
      concurrency: 'unbounded',
    },
  );
});

/**
 * Moves the old app from where it waits into the place, where nothing is. The folder of the place is not made where it
 * is gone, as that of a volume is that is not there.
 */
export const putBack = Effect.fn('putBack')(function* ({ aside, bundle }: HandOverPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;

  yield* fileSystem.rename(aside, bundle);
});

/**
 * Moves the newer app from the place to where it was fetched to, where nothing is.
 */
export const takeOut = Effect.fn('takeOut')(function* ({ bundle, staged }: HandOverPlaces) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.makeDirectory(path.dirname(staged), {
    recursive: true,
  });
  yield* fileSystem.rename(bundle, staged);
});
