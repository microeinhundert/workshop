import { Array, Effect, Record, Result, Schema, String } from 'effect';

import { EngineRunUnclean } from '#src/features/engine-runs/model/engine-run-failures.ts';
import { counted } from '#src/shared/model/counted.ts';

/**
 * The errors a run logged: how many, how many of each log category, and the first of them as logged.
 */
const LoggedErrors = Schema.Struct({
  errors: Schema.Int,
  errorsByCategory: Schema.Record(Schema.String, Schema.Int),
  firstErrors: Schema.Array(Schema.String),
}).pipe(
  Schema.encodeKeys({
    errorsByCategory: 'errors_by_category',
    firstErrors: 'first_errors',
  }),
);

/**
 * The times a run fell back from what it was asked to draw to a stand-in of a kind
 * (`RunResult::NoteFallback`): how many, and the first twenty as `<subject>: <reason>`.
 */
const Fallbacks = Schema.Struct({
  count: Schema.Int,
  first: Schema.Array(Schema.String),
});

/**
 * The result file an agent-mode run of the engine writes where `-ResultFile=` names it, or else as
 * `<program>-<pid>.result.json` into its log folder (`ue_process_result` of the engine's agent tools): why it ended
 * (`ok`, `exit_request`, `fatal_or_crash`, …), the errors it logged and its fallbacks by kind (`default_material`, …).
 */
export const EngineResult = Schema.Struct({
  fallbacks: Schema.Record(Schema.String, Fallbacks).pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  log: LoggedErrors,
  reason: Schema.String,
});

/**
 * The result file of an agent-mode run.
 */
export type EngineResult = typeof EngineResult.Type;

/**
 * Decodes the text of a result file.
 */
export const decodeEngineResult = Schema.decodeEffect(Schema.fromJsonString(EngineResult));

/**
 * What the result file of a run that crashed says, the whole one and the short
 * one the engine writes before it (`WriteCrashRecordNoAlloc`, `RunResult.cpp`).
 */
export const CrashRecord = Schema.Struct({
  reason: Schema.Literal('fatal_or_crash'),
});

/**
 * The reason of a run that ended as it should.
 */
const OK_REASON = 'ok';

/**
 * The count of each category that logged an error, by the category's name.
 */
const categoryCounts = (errorsByCategory: EngineResult['log']['errorsByCategory']) => {
  const counts = Array.map(Record.toEntries(errorsByCategory), ([category, count]) => {
    return `${category} ${count}`;
  });

  return Array.join(Array.sort(counts, String.Order), ', ');
};

/**
 * The verdict of a run, titled as its message names it, from the result file it wrote, since a run that exits with 0
 * may still have failed: fails with `EngineRunUnclean` where the engine does not call it ok, naming the reason, and
 * where it logged an error, naming the count of each category and the first errors.
 */
export const requireCleanRun = (title: string, result: EngineResult): Result.Result<void, EngineRunUnclean> => {
  if (result.reason !== OK_REASON) {
    return Result.fail(
      EngineRunUnclean.make({
        message: `${title} did not end ok but with ${result.reason}, though it ended with 0.`,
      }),
    );
  }

  if (result.log.errors > 0) {
    return Result.fail(
      EngineRunUnclean.make({
        message: `${title} logged ${counted(result.log.errors, 'error')} (${categoryCounts(result.log.errorsByCategory)}), though it ended with 0: ${Array.join(result.log.firstErrors, '; ')}`,
      }),
    );
  }

  return Result.void;
};
