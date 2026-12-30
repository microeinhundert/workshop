import { Effect, FileSystem, String } from 'effect';

import { EngineResultUnreadable } from '#src/features/engine-runs/model/engine-run-failures.ts';

/**
 * The log a run wrote where it was asked to (`-ABSLOG=`), each line ended by `\n` alone:
 * on Linux the engine ends them with `\r\n`. Fails with `EngineResultUnreadable`, naming
 * the file and the cause, where there is none or it cannot be read.
 */
export const readRunLog = Effect.fn('readRunLog')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.readFileString(file).pipe(
    Effect.mapBoth({
      onFailure: (cause) => {
        return EngineResultUnreadable.make({
          message: `The engine left no readable log ${file}: ${cause.message}`,
        });
      },
      onSuccess: String.replaceAll('\r\n', '\n'),
    }),
  );
});
