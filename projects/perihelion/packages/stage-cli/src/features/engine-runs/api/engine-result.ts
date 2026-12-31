import { Array, Console, Effect, FileSystem, Function, Option, pipe, Schema } from 'effect';

import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import type { RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import type { RunFiles } from '#src/features/engine-runs/api/run-files.ts';
import { logLine, resultLine } from '#src/features/engine-runs/model/bad-end.ts';
import { crashLines } from '#src/features/engine-runs/model/engine-crash.ts';
import { CrashRecord, decodeEngineResult, requireCleanRun } from '#src/features/engine-runs/model/engine-result.ts';
import { EngineResultUnreadable } from '#src/features/engine-runs/model/engine-run-failures.ts';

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

  return yield* decodeEngineResult(text).pipe(Effect.mapError(unreadable));
});

/**
 * Says on standard error where the log of a run that ended badly is, below the crash that ended it where there was one:
 * what the log tells of it, or else the result file that says so.
 */
const tellBadEnd = Effect.fnUntraced(function* ({ log, result }: RunFiles) {
  const text = yield* Effect.option(readRunLog(log));
  const crashResult = yield* crashResultOf(result);

  const crash = pipe(
    Option.flatMap(text, crashLines),
    Option.orElse(() => {
      return Option.map(crashResult, (file) => {
        return [resultLine(file)];
      });
    }),
    Option.match({
      onNone: Function.constant([]),
      onSome: (lines) => {
        return ['The engine crashed:', ...lines];
      },
    }),
  );

  yield* Console.error(Array.join([...crash, logLine(log)], '\n'));
});

/**
 * The proof of a run by its result file, since a run that exits with 0 may still have failed: succeeds
 * with the result, and fails with `EngineRunUnclean` where the engine does not call the run ok, naming
 * the reason, or it logged an error, naming the count of each category and the first errors, and with
 * `EngineResultUnreadable` where it left no result. A run that did not exit with 0 fails as it ended,
 * once standard error has told of a crash and named its log, since such a failure prints nothing of its own.
 */
export const cleanResult = Effect.fn('cleanResult')(function* ({ badEnd, files, title }: RunEnd) {
  if (Option.isSome(badEnd)) {
    yield* tellBadEnd(files);

    return yield* badEnd.value;
  }

  const result = yield* readEngineResult(files.result);

  yield* Effect.fromResult(requireCleanRun(title, result));

  return result;
});

/**
 * Fails with what the log of a failed run tells of it, and with the
 * run's own failure where the log tells nothing or cannot be read.
 */
const failAsLogged = Effect.fnUntraced(function* <Failure, Told>(failure: Failure, file: string, toldBy: (text: string, log: string) => Option.Option<Told>) {
  const log = yield* Effect.option(readRunLog(file));

  const told = Option.flatMap(log, (text) => {
    return toldBy(text, file);
  });

  return yield* pipe(told, Option.getOrElse(Function.constant(failure)), Effect.fail);
});

/**
 * The proof {@link cleanResult} gives, for a run whose log may tell why it failed, such as the errors of the shader
 * compiler: where that proof fails, fails with what `toldBy` reads out of the log's text, which it is given with the
 * log's place, and as that proof does where that is nothing.
 */
export const explainedResult = <Told>(toldBy: (text: string, log: string) => Option.Option<Told>) => {
  return (end: RunEnd) => {
    return Effect.catch(cleanResult(end), (failure) => {
      return failAsLogged(failure, end.files.log, toldBy);
    });
  };
};
