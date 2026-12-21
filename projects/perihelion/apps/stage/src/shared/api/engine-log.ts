import { Effect, FileSystem, Path } from 'effect';

import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * The log a run of the project writes into its log folder, under the project's name; the log of an earlier run is kept
 * beside it as `Perihelion-backup-<time>.log`.
 */
const LOG_FILE = 'Perihelion.log';

/**
 * The log the last run of the project wrote into the log folder. Fails with `EngineResultUnreadable`, naming the file
 * and the cause, where there is none.
 */
export const readEngineLog = Effect.fn('readEngineLog')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(folder, LOG_FILE)).pipe(
    Effect.mapError((cause) => {
      return EngineResultUnreadable.make({
        message: `The engine left no readable log ${LOG_FILE} in ${folder}: ${cause.message}`,
      });
    }),
  );
});
