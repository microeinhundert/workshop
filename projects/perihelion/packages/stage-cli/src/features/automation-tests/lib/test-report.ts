import { Console, Effect, Function, Option, pipe } from 'effect';

import { readAutomationReport } from '#src/features/automation-tests/api/automation-report.ts';
import { crashOf } from '#src/features/automation-tests/model/automation-crash.ts';
import { idleEnd, lateEnd, saysNoneMatched, unreportedEnd } from '#src/features/automation-tests/model/automation-end.ts';
import type { AutomationReportUnreadable } from '#src/features/automation-tests/model/automation-failures.ts';
import { mergedReport } from '#src/features/automation-tests/model/automation-report.ts';
import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import type { RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import { crashResultOf } from '#src/features/engine-runs/api/engine-result.ts';

/**
 * What a run that left no report of its tests comes to: a report of none, where its log says that no test
 * matched, with a word on standard error of a crash, a signal or a deadline. Otherwise fails with why there is
 * none: the crash the log tells of, naming the Spec that ran, or else how the run ended, with its result file
 * where that says that the engine crashed, or else, where it ended with 0, that the report cannot be read.
 */
const reportWithout = Effect.fnUntraced(function* (unreadable: AutomationReportUnreadable, { badEnd, files: { log, result } }: RunEnd) {
  const text = yield* Effect.option(readRunLog(log));
  const crashResult = yield* crashResultOf(result);

  const crash = Option.flatMap(text, (written) => {
    return crashOf(written, log);
  });

  if (Option.isNone(crash) && Option.exists(text, saysNoneMatched)) {
    const told = Option.flatMap(badEnd, (end) => {
      return Option.map(idleEnd(end, crashResult), (line) => {
        return Console.error(line);
      });
    });

    yield* Effect.transposeOption(told);

    return mergedReport([]);
  }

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
 * Says on standard error how a run ended whose tests had written their report, where it ended badly.
 */
const tellLateEnd = Effect.fnUntraced(function* ({ badEnd, files }: RunEnd) {
  if (Option.isSome(badEnd)) {
    const crashResult = yield* crashResultOf(files.result);

    yield* Console.error(lateEnd(badEnd.value, crashResult));
  }
});

/**
 * The proof of a run of the Automation tests by the report they write into the folder, which it gives.
 * The engine writes the report once, whole, when the last test has ended and before it begins to exit,
 * so a report that can be read is the verdict whatever the engine ends with after it: how it ended is
 * then said on standard error. Where there is none, gives a report of no test where the log says that none
 * matched, and otherwise fails with `AutomationTestsCrashed`, naming the Spec that ran and what went wrong,
 * where the run's log tells of a crash, with `AutomationTestsUnreported` where the run ended badly
 * otherwise, and with `AutomationReportUnreadable` where it ended with 0.
 */
export const reportIn = (folder: string) => {
  return Effect.fn('reportIn')(function* (end: RunEnd) {
    return yield* readAutomationReport(folder).pipe(
      Effect.tap(tellLateEnd(end)),
      Effect.catchTag('AutomationReportUnreadable', (unreadable) => {
        return reportWithout(unreadable, end);
      }),
    );
  });
};
