import { Array, Effect, FileSystem, Path } from 'effect';

import { CaptureIncomplete } from '#src/shared/model/capture-failures.ts';

/**
 * Removes the files of an earlier capture under the same names, so that what the next capture leaves is its own.
 */
export const clearCaptureFiles = Effect.fn('clearCaptureFiles')(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.remove(path.join(folder, file), {
        force: true,
      });
    },
    {
      concurrency: 'unbounded',
      discard: true,
    },
  );
});

/**
 * The verdict of a capture whose run exited with zero, from the files it left, since a zero exit alone does not prove
 * the capture wrote them (a run that fails exits with its own code before this is asked): fails with
 * `CaptureIncomplete` naming every file missing from the folder.
 */
export const verifyCaptureFiles = Effect.fn('verifyCaptureFiles')(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const missing = yield* Effect.filter(
    files,
    (file) => {
      return Effect.map(fileSystem.exists(path.join(folder, file)), (exists) => {
        return !exists;
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  if (Array.isReadonlyArrayNonEmpty(missing)) {
    return yield* CaptureIncomplete.make({
      message: `The capture ended without writing every file into ${folder}; missing: ${Array.join(missing, ', ')}`,
    });
  }
});
