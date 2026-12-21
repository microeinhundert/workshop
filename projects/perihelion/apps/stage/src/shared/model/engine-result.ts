import { Array, Option, pipe, Record, Result, Schema, String } from 'effect';

import { counted } from '#src/shared/model/counted.ts';
import { EngineRunUnclean } from '#src/shared/model/stage-failures.ts';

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
 * A mark a run set on its way, which it also logs as `UE_RUN <kind> <rest>`: its seed (`SEED`), its capture
 * (`CAPTURE`), its end (`DONE`), ….
 */
const RunMarker = Schema.Struct({
  kind: Schema.String,
  rest: Schema.String,
});

/**
 * The times a run fell back from what it was asked to draw to a stand-in of a kind (`RunResult::NoteFallback`): how
 * many, and the first twenty as `<subject>: <reason>`.
 */
const Fallbacks = Schema.Struct({
  count: Schema.Int,
  first: Schema.Array(Schema.String),
});

/**
 * The result file an agent-mode run of the engine writes as `<program>-<pid>.result.json` into its log folder
 * (`ue_process_result` of the engine's agent tools): why it ended (`ok`, `exit_request`, `fatal_or_crash`, …), the
 * errors it logged, its fallbacks by kind (`default_material`, …) and, where it got that far, its command line as it
 * logged it and the marks it set.
 */
export const EngineResult = Schema.Struct({
  commandLine: Schema.optionalKey(Schema.String),
  fallbacks: Schema.optionalKey(Schema.Record(Schema.String, Fallbacks)),
  log: LoggedErrors,
  markers: Schema.optionalKey(Schema.Array(RunMarker)),
  reason: Schema.String,
}).pipe(
  Schema.encodeKeys({
    commandLine: 'command_line',
  }),
);

/**
 * The result file of an agent-mode run.
 */
export type EngineResult = typeof EngineResult.Type;

/**
 * The seed a run drew for its random streams, new to every run where no `-AgentSeed=` names one, as its `SEED` mark
 * holds it; none where the result file holds no such mark.
 */
export const runSeed = ({ markers = [] }: EngineResult) => {
  return pipe(
    Array.findFirst(markers, ({ kind }) => {
      return kind === 'SEED';
    }),
    Option.map(({ rest }) => {
      return rest;
    }),
  );
};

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
