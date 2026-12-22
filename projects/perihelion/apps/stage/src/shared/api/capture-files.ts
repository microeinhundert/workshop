import { absentWhenMissing } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';

import { CaptureIncomplete } from '#src/shared/model/capture-failures.ts';

/**
 * How the engine begins the name of each frame of a sequence, before its number.
 */
const SEQUENCE_FRAME_NAME = 'MovieFrame';

/**
 * Removes the files and folders of an earlier capture under the same names, so that what the next capture leaves is its
 * own.
 */
export const clearCaptureFiles = Effect.fn('clearCaptureFiles')(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.remove(path.join(folder, file), {
        force: true,
        recursive: true,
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

/**
 * The verdict of a sequence whose run exited with zero, from the frames it left in its folder: fails with
 * `CaptureIncomplete`, saying how many of them were written and where, where any is missing, since the change from
 * frame to frame would then be measured over a gap.
 */
export const verifySequence = Effect.fn('verifySequence')(function* (folder: string, frames: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const files = yield* absentWhenMissing(fileSystem.readDirectory(folder));

  const written = pipe(files, Option.getOrElse(Function.constant(Array.empty<string>())), Array.countBy(String.startsWith(SEQUENCE_FRAME_NAME)));

  if (written < frames) {
    return yield* CaptureIncomplete.make({
      message: `The capture wrote ${written} of the ${frames} frames of its sequence into ${folder}.`,
    });
  }
});
