import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Option, Path } from 'effect';

import { lastWritten } from '#src/features/source-lint/api/file-times.ts';

/**
 * The folder the build writes a module of the project into, below the folder of its files.
 */
const MODULE = 'Mac/arm64/UnrealEditor/Development/Perihelion';

/**
 * The response file the build writes for a source of the project, below the folder of the build's files.
 */
export const CUES_RESPONSE = `${MODULE}/Cues.cpp.o.rsp`;

/**
 * A second response file of the build's.
 */
export const LASERS_RESPONSE = `${MODULE}/Lasers.cpp.o.rsp`;

/**
 * The file the build tool notes a build's actions in, which only a build writes.
 */
export const MAKEFILE = 'Mac/arm64/PerihelionEditor/Development/Makefile.bin';

/**
 * What a build left: both response files, one of them with an older version beside it, and its makefile.
 */
export const BUILT = {
  [`${LASERS_RESPONSE}.old`]: '-an-earlier-build',
  [CUES_RESPONSE]: '-include-pch "UnrealEd.gch"',
  [LASERS_RESPONSE]: '-include-pch "UnrealEd.gch"',
  [MAKEFILE]: 'actions',
};

/**
 * Dates files of a folder back, as those an earlier run left, since two written in one test can share a millisecond.
 */
export const datedBack = Effect.fnUntraced(function* (folder: string, files: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      return fileSystem.utimes(path.join(folder, file), 1000, 1000);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Writes files anew as the build tool does: the version that was there stays beside each as `<file>.old`.
 */
export const rewrittenByBuildTool = Effect.fnUntraced(function* (folder: string, files: readonly string[], text: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    files,
    (file) => {
      const target = path.join(folder, file);

      return Effect.andThen(fileSystem.rename(target, `${target}.old`), fileSystem.writeFileString(target, text));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Writes what a build left into a folder, dated back.
 */
export const builtBefore = Effect.fnUntraced(function* (folder: string) {
  yield* writeFiles(folder, BUILT);
  yield* datedBack(folder, [CUES_RESPONSE, LASERS_RESPONSE, MAKEFILE]);
});

/**
 * The text of a file of a folder, with when it was last written, in milliseconds.
 */
const textAndTime = (folder: string) => {
  return Effect.fnUntraced(function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const target = path.join(folder, file);
    const text = yield* fileSystem.readFileString(target);
    const writtenAt = yield* lastWritten(target);

    return {
      text,
      writtenAt: Option.getOrUndefined(writtenAt),
    };
  });
};

/**
 * The texts of files of a folder, with when each was last written, in milliseconds.
 */
export const textsAndTimes = (folder: string, files: readonly string[]) => {
  return Effect.forEach(files, textAndTime(folder), {
    concurrency: 1,
  });
};
