import { Effect, FileSystem, Path, Schema } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { EngineResult, requireCleanRun } from '#src/shared/model/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * Decodes the text of a result file.
 */
const decodeResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * The name of the result file an agent-mode run writes, `<program>-<pid>.result.json` after the file name of the
 * program it ran and its process id: `UnrealEditor-Cmd-<pid>.result.json` for a commandlet or the tests,
 * `UnrealEditor-<pid>.result.json` for the game.
 */
const resultFileName = (path: Path.Path, run: EngineRun, pid: ChildProcessSpawner.ProcessId) => {
  return `${path.basename(run.command)}-${pid}.result.json`;
};

/**
 * Reads and decodes a result file.
 */
const readResultFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const text = yield* fileSystem.readFileString(file);

  return yield* decodeResult(text);
});

/**
 * The result file an agent-mode run of the engine wrote into the log folder, by its program and process id. Fails with
 * `EngineResultUnreadable`, naming the file and the cause, where there is none or it is not a result.
 */
const readEngineResult = Effect.fnUntraced(function* (folder: string, run: EngineRun, pid: ChildProcessSpawner.ProcessId) {
  const path = yield* Path.Path;
  const file = resultFileName(path, run, pid);

  return yield* readResultFile(path.join(folder, file)).pipe(
    Effect.mapError((cause) => {
      return EngineResultUnreadable.make({
        message: `The engine left no readable result file ${file} in ${folder}: ${cause.message}`,
      });
    }),
  );
});

/**
 * Runs an agent-mode run of the engine and passes on the result file it wrote into the log folder, since a run that
 * exits with 0 may still have failed: succeeds with the result, and fails with `EngineRunUnclean` where the engine does
 * not call the run ok, naming the reason, or it logged an error, naming the count of each category and the first
 * errors.
 */
export const runEngineCleanly = Effect.fn('runEngineCleanly')(function* (run: EngineRun, logs: string) {
  const pid = yield* runEngineInTurn(run);
  const result = yield* readEngineResult(logs, run, pid);

  yield* Effect.fromResult(requireCleanRun(run.title, result));

  return result;
});
