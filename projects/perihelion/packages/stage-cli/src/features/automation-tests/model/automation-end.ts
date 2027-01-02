import { Array, Option, Predicate, String } from 'effect';

import { type AutomationReportUnreadable, AutomationTestsUnreported } from '#src/features/automation-tests/model/automation-failures.ts';
import { type BadEnd, logLine, resultLine } from '#src/features/engine-runs/model/bad-end.ts';
import type { EngineRunFailed } from '#src/features/engine-runs/model/engine-run-failures.ts';

/**
 * Whether a run's log says that no test matched what the run was
 * to test, after which the engine ends without a report of any.
 */
export const saysNoneMatched = String.includes("LogAutomationCommandLine: Error: No automation tests matched '");

/**
 * Whether the log of a part says that the stage gave it no test, as where there are fewer
 * Specs to share out than parts (`Tests/TestPart.cpp`): it then ends without a report.
 */
export const saysNoneDealt = String.includes('LogPerihelionTestPart: Display: This part has no test to run');

/**
 * What names the result file of a run that crashed, where it says so.
 */
const resultLines = (crashResult: Option.Option<string>) => {
  return Array.map(Option.toArray(crashResult), resultLine);
};

/**
 * What a run left that ended badly once its verdict stood: what its log
 * tells of a crash, the result file that tells of one, and the log.
 */
interface LateLeavings {
  readonly crash: Option.Option<readonly string[]>;
  readonly crashResult: Option.Option<string>;
  readonly log: string;
}

/**
 * What a run says of its bad end once its verdict stood, `after` what: that the engine
 * crashed as it exited, where the run's log or its result file says so, with what they
 * tell of it, or else that it did not exit as it should; how it ended, and the log.
 */
export const lateEnd = (after: string, end: BadEnd, { crash, crashResult, log }: LateLeavings) => {
  const told = [...Option.getOrElse(crash, Array.empty<string>), ...resultLines(crashResult)];
  const how = Array.isReadonlyArrayNonEmpty(told) ? 'crashed as it exited' : 'did not exit as it should';

  return Array.join([`The engine ${how}, after ${after}: ${end.message}`, ...told, logLine(log)], '\n');
};

/**
 * The codes the engine exits with where it stops itself: past its hour,
 * without a line of log for ten minutes and as a thread hangs (`RunResult.h`).
 */
const WATCHDOG_CODES = [124, 125, 126];

/**
 * Whether the engine exited by itself, if not with 0, and was not ended by its watchdog.
 */
export const isOwnExit = (end: BadEnd): end is EngineRunFailed => {
  return Predicate.isTagged(end, 'EngineRunFailed') && !Array.contains(WATCHDOG_CODES, end.exitCode);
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
