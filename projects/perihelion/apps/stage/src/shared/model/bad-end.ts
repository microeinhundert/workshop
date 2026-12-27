import type { EngineRunFailed, EngineRunSignalled, EngineRunTimedOut } from '#src/shared/model/stage-failures.ts';

/**
 * How a run of the engine ended that did not exit with 0: with another code, by a signal or at its deadline.
 */
export type BadEnd = EngineRunFailed | EngineRunSignalled | EngineRunTimedOut;

/**
 * The line that names a run's log.
 */
export const logLine = (log: string) => {
  return `The run’s log: ${log}`;
};
