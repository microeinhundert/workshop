import { Array, Option, Predicate } from 'effect';

import { type AutomationReportUnreadable, AutomationTestsUnreported, type EngineRunFailed, type EngineRunSignalled, type EngineRunTimedOut } from '#src/shared/model/stage-failures.ts';

/**
 * How a run of the Automation tests ended that did not exit with 0: with another code, by a signal or at its deadline.
 */
export type BadEnd = EngineRunFailed | EngineRunSignalled | EngineRunTimedOut;

/**
 * What names the crash report of a run, where there is one.
 */
const reportLines = (crashReport: Option.Option<string>) => {
  return Array.map(Option.toArray(crashReport), (folder) => {
    return `The crash report: ${folder}`;
  });
};

/**
 * What a run says of its bad end where the report of its tests was already written, which stays the verdict: that the
 * engine crashed as it exited, where it left a crash report, with that report, or else that it did not exit as it
 * should; and how it ended.
 */
export const lateEnd = (end: BadEnd, crashReport: Option.Option<string>) => {
  const how = Option.isSome(crashReport) ? 'crashed as it exited' : 'did not exit as it should';

  return Array.join([`The engine ${how}, after the tests had written their report: ${end.message}`, ...reportLines(crashReport)], '\n');
};

/**
 * What a run left beside the report its tests did not write: why there is none to read, the crash report and its log.
 */
interface Leavings {
  readonly crashReport: Option.Option<string>;
  readonly log: string;
  readonly unreadable: AutomationReportUnreadable;
}

/**
 * The failure of a run that ended badly before the report of its tests was written: how it ended, that there is no
 * report, the crash report where there is one, and the log. Its exit code is the engine's, or 1 where it left none.
 */
export const unreportedEnd = (end: BadEnd, { crashReport, log, unreadable }: Leavings) => {
  return AutomationTestsUnreported.make({
    exitCode: Predicate.isTagged(end, 'EngineRunFailed') ? end.exitCode : 1,
    message: Array.join([end.message, unreadable.message, ...reportLines(crashReport), `The run’s log: ${log}`], '\n'),
  });
};
