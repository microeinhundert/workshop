import { Effect, FileSystem, Path, Schema } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { EngineResult } from '#src/shared/model/engine-result.ts';
import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * Decodes the text of a result file.
 */
const decodeResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * The name of the result file an agent-mode run of the engine's command line writes, by its process id.
 */
const resultFileName = (pid: ChildProcessSpawner.ProcessId) => {
  return `UnrealEditor-Cmd-${pid}.result.json`;
};

/**
 * Reads the result file of a run of the engine's command line, by its process id, from the log folder.
 */
const readResultFile = Effect.fnUntraced(function* (folder: string, pid: ChildProcessSpawner.ProcessId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const text = yield* fileSystem.readFileString(path.join(folder, resultFileName(pid)));

  return yield* decodeResult(text);
});

/**
 * The result file an agent-mode run of the engine's command line wrote into the log folder, by the run's process id.
 * Fails with `EngineResultUnreadable`, naming the file and the cause, where there is none or it is not a result.
 */
export const readEngineResult = Effect.fn('readEngineResult')(
  function* (folder: string, pid: ChildProcessSpawner.ProcessId) {
    return yield* readResultFile(folder, pid);
  },
  (effect, folder, pid) => {
    return Effect.mapError(effect, (cause) => {
      return EngineResultUnreadable.make({
        message: `The engine left no readable result file ${resultFileName(pid)} in ${folder}: ${cause.message}`,
      });
    });
  },
);
