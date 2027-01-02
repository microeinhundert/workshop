import { Console, Effect, Function, Option, pipe } from 'effect';

import { readAutomationReport } from '#src/features/automation-tests/api/automation-report.ts';
import { crashOf } from '#src/features/automation-tests/model/automation-crash.ts';
import { isOwnExit, lateEnd, saysNoneDealt, saysNoneMatched, unreportedEnd } from '#src/features/automation-tests/model/automation-end.ts';
import type { AutomationReportUnreadable } from '#src/features/automation-tests/model/automation-failures.ts';
import { mergedReport } from '#src/features/automation-tests/model/automation-report.ts';
import { readRunLog } from '#src/features/engine-runs/api/engine-log.ts';
import type { RunEnd } from '#src/features/engine-runs/api/engine-process.ts';
import { crashResultOf } from '#src/features/engine-runs/api/engine-result.ts';
import { crashLines } from '#src/features/engine-runs/model/engine-crash.ts';

/**
 * Says on standard error how a run ended badly once its verdict
 * stood, `after` what, with what its log tells of a crash.
 */
const tellLateEnd = Effect.fnUntraced(function* (after: string, { badEnd, files: { log } }: Pick<RunEnd, 'badEnd' | 'files'>, crashResult: Option.Option<string>) {
  if (Option.isSome(badEnd)) {
    const text = yield* Effect.option(readRunLog(log));

    const told = lateEnd(after, badEnd.value, {
      crash: Option.flatMap(text, crashLines),
      crashResult,
      log,
    });

    yield* Console.error(told);
  }
});

/**
 * What a run that left no report of its tests comes to: a report of none, where its log says that no test matched,
 * with a word on standard error of an end other than the exit the engine always makes then. Otherwise fails with why
 * there is none: the crash the log tells of, naming the Spec that ran, or else how the run ended, with its result
 * file where that says that the engine crashed, or else, where it ended with 0, that the report cannot be read.
 */
const reportWithout = Effect.fnUntraced(function* (unreadable: AutomationReportUnreadable, { badEnd, files }: RunEnd, crashResult: Option.Option<string>) {
  const { log } = files;
  const text = yield* Effect.option(readRunLog(log));

  const crash = Option.flatMap(text, (written) => {
    return crashOf(written, log);
  });

  if (Option.isNone(crash) && Option.exists(text, saysNoneMatched)) {
    const unusual = Option.filter(badEnd, (end) => {
      return Option.isSome(crashResult) || !isOwnExit(end);
    });

    const end = {
      badEnd: unusual,
      files,
    };

    yield* tellLateEnd('it had found no test to run', end, crashResult);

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
    const crashResult = yield* crashResultOf(end.files.result);

    return yield* readAutomationReport(folder).pipe(
      Effect.tap(tellLateEnd('the tests had written their report', end, crashResult)),
      Effect.catchTag('AutomationReportUnreadable', (unreadable) => {
        return reportWithout(unreadable, end, crashResult);
      }),
    );
  });
};

/**
 * The proof of one part of a run as {@link reportIn} gives it, or none where the stage had no test to
 * give the part, with a word on standard error where it then did not exit as it should.
 */
export const partReportIn = (folder: string) => {
  const reported = reportIn(folder);

  return Effect.fn('partReportIn')(function* (end: RunEnd) {
    const text = yield* Effect.option(readRunLog(end.files.log));

    if (!Option.exists(text, saysNoneDealt)) {
      return yield* Effect.asSome(reported(end));
    }

    const crashResult = yield* crashResultOf(end.files.result);

    yield* tellLateEnd('it had been given no test to run', end, crashResult);

    return Option.none();
  });
};
