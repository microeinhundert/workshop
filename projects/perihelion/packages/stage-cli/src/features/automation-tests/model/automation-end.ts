import { Array, Option, Predicate, String } from 'effect';

import { type AutomationReportUnreadable, AutomationTestsUnreported } from '#src/features/automation-tests/model/automation-failures.ts';
import { type BadEnd, logLine } from '#src/features/engine-runs/model/bad-end.ts';

/**
 * Whether a run's log says that no test matched what the run was
 * to test, after which the engine ends without a report of any.
 */
export const saysNoneMatched = String.includes("LogAutomationCommandLine: Error: No automation tests matched '");

/**
 * What names the result file of a run that crashed, where it says so.
 */
const resultLines = (crashResult: Option.Option<string>) => {
  return Array.map(Option.toArray(crashResult), (file) => {
    return `The run’s result: ${file}`;
  });
};

/**
 * What a run says of its bad end where the report of its tests was already written, which
 * stays the verdict: that the engine crashed as it exited, where the run's result file
 * says so, with that file, or else that it did not exit as it should; and how it ended.
 */
export const lateEnd = (end: BadEnd, crashResult: Option.Option<string>) => {
  const how = Option.isSome(crashResult) ? 'crashed as it exited' : 'did not exit as it should';

  return Array.join([`The engine ${how}, after the tests had written their report: ${end.message}`, ...resultLines(crashResult)], '\n');
};

/**
 * What a run left beside the report its tests did not write: why there
 * is none to read, the result file that tells of a crash and its log.
 */
interface Leavings {
  readonly crashResult: Option.Option<string>;
  readonly log: string;
  readonly unreadable: AutomationReportUnreadable;
}

/**
 * The failure of a run that ended badly before the report of its tests was
 * written: how it ended, that there is no report, the result file where it tells
 * of a crash, and the log. Its exit code is the engine's, or 1 where it left none.
 */
export const unreportedEnd = (end: BadEnd, { crashResult, log, unreadable }: Leavings) => {
  return AutomationTestsUnreported.make({
    exitCode: Predicate.isTagged(end, 'EngineRunFailed') ? end.exitCode : 1,
    message: Array.join([end.message, unreadable.message, ...resultLines(crashResult), logLine(log)], '\n'),
  });
};
