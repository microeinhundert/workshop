import { Effect, FileSystem, Schema } from 'effect';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { dropMarkers, runFilesOf, writingInto } from '#src/shared/api/run-files.ts';
import { EngineResult, requireCleanRun } from '#src/shared/model/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * Decodes the text of a result file.
 */
const decodeResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * The result file an agent-mode run of the engine wrote where it was asked to. Fails with `EngineResultUnreadable`,
 * naming the file and the cause, where there is none or it is not a result.
 */
const readEngineResult = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  /**
   * The failure that names the file and why it is no result.
   */
  const unreadable = (cause: { readonly message: string }) => {
    return EngineResultUnreadable.make({
      message: `The engine left no readable result file ${file}: ${cause.message}`,
    });
  };

  const text = yield* fileSystem.readFileString(file).pipe(Effect.mapError(unreadable));

  return yield* decodeResult(text).pipe(Effect.mapError(unreadable));
});

/**
 * Runs an agent-mode run of the engine, whose turn it is, with a log and a result file of its own, and passes on the
 * result and where its log is, since a run that exits with 0 may still have failed: succeeds with them, and fails with
 * `EngineRunUnclean` where the engine does not call the run ok, naming the reason, or it logged an error, naming the
 * count of each category and the first errors. Leaves the result file without its markers, which only the log keeps.
 */
export const runEngineCleanly = Effect.fn('runEngineCleanly')(function* (run: EngineRun) {
  const files = yield* runFilesOf(run);

  yield* runEngine(writingInto(run, files));
  const result = yield* readEngineResult(files.result);

  yield* dropMarkers(files.result);
  yield* Effect.fromResult(requireCleanRun(run.title, result));

  return {
    log: files.log,
    result,
  };
});
