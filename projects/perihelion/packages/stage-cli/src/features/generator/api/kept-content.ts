import { Effect, FileSystem, Path } from 'effect';

import { ContentNotKept } from '#src/features/generator/model/content-failures.ts';

/**
 * Copies a run's content folder to a folder below `Saved/`, in place of what an earlier copy
 * left there, so that the files a second run saves otherwise can be set beside the first run's.
 * Fails with `ContentNotKept`, naming the folder and the cause, where the copy cannot be made.
 */
export const keepContent = Effect.fn('keepContent')(function* (content: string, kept: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.gen(function* () {
    yield* fileSystem.remove(kept, {
      force: true,
      recursive: true,
    });
    yield* fileSystem.makeDirectory(path.dirname(kept), {
      recursive: true,
    });
    yield* fileSystem.copy(content, kept);
  }).pipe(
    Effect.mapError((cause) => {
      return ContentNotKept.make({
        message: `The first run's Content/ could not be kept in ${kept}: ${cause.message}`,
      });
    }),
  );
});
