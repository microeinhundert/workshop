import { Console, Effect, FileSystem, Function, Option, pipe, Schema } from 'effect';

import { readRunLog } from '#src/shared/api/engine-log.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { dropMarkers, type RunFiles, runFilesOf, writingInto } from '#src/shared/api/run-files.ts';
import { logLine } from '#src/shared/model/bad-end.ts';
import { CrashRecord, EngineResult, requireCleanRun } from '#src/shared/model/engine-result.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { EngineResultUnreadable } from '#src/shared/model/stage-failures.ts';

/**
 * Decodes the text of a result file.
 */
const decodeResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * Decodes the text of the result file of a crashed run.
 */
const decodeCrashRecord = Schema.decodeEffect(Schema.fromJsonString(CrashRecord));

/**
 * The result file of a run, where it says that the engine crashed; none where it says otherwise, or cannot be read. The
 * run's log may not tell of the crash: the engine closes it before the last of its exit.
 */
export const crashResultOf = Effect.fn('crashResultOf')(
  function* (file: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const text = yield* fileSystem.readFileString(file);

    yield* decodeCrashRecord(text);

    return Option.some(file);
  },
  Effect.orElseSucceed(Option.none<string>),
);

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
 * Runs an agent-mode run of the engine, whose turn it is, with its log and its result file where the given files are,
 * and passes on the result, since a run that exits with 0 may still have failed: succeeds with it, and fails with
 * `EngineRunUnclean` where the engine does not call the run ok, naming the reason, or it logged an error, naming the
 * count of each category and the first errors. A run that did not exit with 0 fails as under `runEngine`, once a line
 * on standard error has named its log, since such a failure prints nothing of its own. Leaves the result file without
 * its markers, which only the log keeps.
 */
const runEngineInto = Effect.fn('runEngineInto')(function* (run: EngineRun, files: RunFiles) {
  yield* runEngine(writingInto(run, files)).pipe(
    Effect.tapErrorTag(['EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut'], () => {
      return Console.error(logLine(files.log));
    }),
  );

  const result = yield* readEngineResult(files.result);

  yield* dropMarkers(files.result);
  yield* Effect.fromResult(requireCleanRun(run.title, result));

  return result;
});

/**
 * Runs an agent-mode run of the engine as {@link runEngineInto} does, with a log and a result file of its own, and
 * passes on where its log is with the result.
 */
export const runEngineCleanly = Effect.fn('runEngineCleanly')(function* (run: EngineRun) {
  const files = yield* runFilesOf(run);
  const result = yield* runEngineInto(run, files);

  return {
    log: files.log,
    result,
  };
});

/**
 * Fails with what the log of a failed run tells of it, and with the run's own failure where the log tells nothing or
 * cannot be read.
 */
const failAsLogged = Effect.fnUntraced(function* <Failure, Told>(failure: Failure, file: string, toldBy: (text: string, log: string) => Option.Option<Told>) {
  const log = yield* Effect.option(readRunLog(file));

  const told = Option.flatMap(log, (text) => {
    return toldBy(text, file);
  });

  return yield* pipe(told, Option.getOrElse(Function.constant(failure)), Effect.fail);
});

/**
 * Runs an agent-mode run of the engine as {@link runEngineInto} does, with a log and a result file of its own, for a
 * run whose log may tell why it failed, such as the errors of the shader compiler: where it ended badly, fails with
 * what `toldBy` reads out of the log's text, which it is given with the log's place, and as {@link runEngineInto} does
 * where that is nothing. A run that may still go on (`EngineRunUnfinished`) says so whatever its log holds.
 */
export const runEngineExplained = Effect.fn('runEngineExplained')(function* <Told>(run: EngineRun, toldBy: (text: string, log: string) => Option.Option<Told>) {
  const files = yield* runFilesOf(run);

  yield* runEngineInto(run, files).pipe(
    Effect.catchTag(['EngineResultUnreadable', 'EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut', 'EngineRunUnclean'], (failure) => {
      return failAsLogged(failure, files.log, toldBy);
    }),
  );
});
