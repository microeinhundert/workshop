import { Clock, Console, Effect, Function, Option, pipe } from 'effect';

import { readAutomationReport } from '#src/shared/api/automation-report.ts';
import { crashReportOf } from '#src/shared/api/crash-reports.ts';
import { readRunLog } from '#src/shared/api/engine-log.ts';
import { clearEngineOutput } from '#src/shared/api/engine-output.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { dropMarkers, runFilesOf, writingInto } from '#src/shared/api/run-files.ts';
import { crashOf } from '#src/shared/model/automation-crash.ts';
import { type BadEnd, lateEnd, unreportedEnd } from '#src/shared/model/automation-end.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import type { AutomationReportUnreadable } from '#src/shared/model/stage-failures.ts';
import type { StageLayout } from '#src/shared/model/stage-layout.ts';

/**
 * How a run of the tests ended: where its log is, how it ended where it did not exit with 0, and the report of its
 * crash where the engine left one.
 */
interface RunEnd {
  readonly badEnd: Option.Option<BadEnd>;
  readonly crashReport: Option.Option<string>;
  readonly log: string;
}

/**
 * The run of the tests to its end, with a log and a result file of its own, whatever the engine ends it with. A run
 * that may still go on (`EngineRunUnfinished`) fails.
 */
const endOf = Effect.fnUntraced(function* (run: EngineRun, crashReports: string) {
  const files = yield* runFilesOf(run);
  const startedAt = yield* Clock.currentTimeMillis;

  const badEnd = yield* runEngine(writingInto(run, files)).pipe(Effect.andThen(dropMarkers(files.result)), Effect.as(Option.none<BadEnd>()), Effect.catchTag(['EngineRunFailed', 'EngineRunSignalled', 'EngineRunTimedOut'], Effect.succeedSome));

  const end: RunEnd = {
    badEnd,
    crashReport: yield* crashReportOf(files.result, crashReports, startedAt),
    log: files.log,
  };

  return end;
});

/**
 * Why a run left no report of its tests: the crash its log tells of, naming the Spec that ran, or else how the run
 * ended, or else, where it ended with 0, that the report cannot be read.
 */
const failureWithout = Effect.fnUntraced(function* (unreadable: AutomationReportUnreadable, { badEnd, crashReport, log }: RunEnd) {
  const text = yield* Effect.option(readRunLog(log));

  const crash = Option.flatMap(text, (written) => {
    return crashOf(written, log);
  });

  const unreported = Option.map(badEnd, (end) => {
    return unreportedEnd(end, {
      crashReport,
      log,
      unreadable,
    });
  });

  return yield* pipe(crash, Option.orElse(Function.constant(unreported)), Option.getOrElse(Function.constant(unreadable)), Effect.fail);
});

/**
 * The report of the Automation tests a run of the engine wrote, all in the run's own turn, since every test run of the
 * checkout writes the same folder, which is emptied first. The engine writes the report once, whole, when the last test
 * has ended and before it begins to exit, so a report that can be read is the verdict whatever the engine ends with
 * after it: how it ended is then said on standard error. Where there is none, fails with `AutomationTestsCrashed`,
 * naming the Spec that ran and what went wrong, where the run's log tells of a crash, with `AutomationTestsUnreported`
 * where the run ended badly otherwise, and with `AutomationReportUnreadable` where it ended with 0.
 */
export const reportOfTests = Effect.fn('reportOfTests')(function* (run: EngineRun, { automationReport, crashReports }: StageLayout) {
  yield* clearEngineOutput(automationReport);

  const end = yield* endOf(run, crashReports);

  const report = yield* readAutomationReport(automationReport).pipe(
    Effect.catchTag('AutomationReportUnreadable', (unreadable) => {
      return failureWithout(unreadable, end);
    }),
  );

  if (Option.isSome(end.badEnd)) {
    yield* Console.error(lateEnd(end.badEnd.value, end.crashReport));
  }

  return report;
});
