import { Console, Effect, Function, Option, pipe } from 'effect';

import { readAutomationReport } from '#src/features/automation-tests/api/automation-report.ts';
import { crashOf } from '#src/features/automation-tests/model/automation-crash.ts';
import { lateEnd, unreportedEnd } from '#src/features/automation-tests/model/automation-end.ts';
import type { AutomationReportUnreadable } from '#src/features/automation-tests/model/automation-failures.ts';
import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import type { RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import { crashResultOf } from '#src/features/engine-runs/api/engine-result.ts';

/**
 * Why a run left no report of its tests: the crash its log tells of, naming the Spec
 * that ran, or else how the run ended, with its result file where that says that the
 * engine crashed, or else, where it ended with 0, that the report cannot be read.
 */
const failureWithout = Effect.fnUntraced(function* (unreadable: AutomationReportUnreadable, { badEnd, files: { log } }: RunEnd, crashResult: Option.Option<string>) {
  const text = yield* Effect.option(readRunLog(log));

  const crash = Option.flatMap(text, (written) => {
    return crashOf(written, log);
  });

  const unreported = Option.map(badEnd, (end) => {
    return unreportedEnd(end, {
      crashResult,
      log,
      unreadable,
    });
  });

  return yield* pipe(crash, Option.orElse(Function.constant(unreported)), Option.getOrElse(Function.constant(unreadable)), Effect.fail);
});

/**
 * The proof of a run of the Automation tests by the report they write into the folder, which it gives.
 * The engine writes the report once, whole, when the last test has ended and before it begins to exit,
 * so a report that can be read is the verdict whatever the engine ends with after it: how it ended is
 * then said on standard error. Where there is none, fails with `AutomationTestsCrashed`, naming the Spec
 * that ran and what went wrong, where the run's log tells of a crash, with `AutomationTestsUnreported`
 * where the run ended badly otherwise, and with `AutomationReportUnreadable` where it ended with 0.
 */
export const reportIn = (folder: string) => {
  return Effect.fn('reportIn')(function* (end: RunEnd) {
    const crashResult = yield* crashResultOf(end.files.result);

    const report = yield* readAutomationReport(folder).pipe(
      Effect.catchTag('AutomationReportUnreadable', (unreadable) => {
        return failureWithout(unreadable, end, crashResult);
      }),
    );

    if (Option.isSome(end.badEnd)) {
      yield* Console.error(lateEnd(end.badEnd.value, crashResult));
    }

    return report;
  });
};
