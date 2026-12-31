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
 * What a run says of its bad end once its verdict stood, `after` what: that the engine
 * crashed as it exited, where the run's result file says so, with that file, or else
 * that it did not exit as it should; and how it ended.
 */
const endAfter = (after: string, end: BadEnd, crashResult: Option.Option<string>) => {
  const how = Option.isSome(crashResult) ? 'crashed as it exited' : 'did not exit as it should';

  return Array.join([`The engine ${how}, after ${after}: ${end.message}`, ...resultLines(crashResult)], '\n');
};

/**
 * What a run says of its bad end where the report of its tests was already written, which stays the verdict.
 */
export const lateEnd = (end: BadEnd, crashResult: Option.Option<string>) => {
  return endAfter('the tests had written their report', end, crashResult);
};

/**
 * The codes the engine exits with where it stops itself: past its hour,
 * without a line of log for ten minutes and as a thread hangs (`RunResult.h`).
 */
const WATCHDOG_CODES = [124, 125, 126];

/**
 * Whether the engine ended by itself with a code that is not its watchdog's.
 */
const isOwnExit = (end: BadEnd) => {
  return Predicate.isTagged(end, 'EngineRunFailed') && !Array.contains(WATCHDOG_CODES, end.exitCode);
};

/**
 * What a run that found no test says of its bad end, none where that is
 * the code the engine always exits with then: one of its own and no crash.
 */
export const idleEnd = (end: BadEnd, crashResult: Option.Option<string>) => {
  return Option.liftPredicate(endAfter('it had found no test to run', end, crashResult), () => {
    return Option.isSome(crashResult) || !isOwnExit(end);
  });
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
