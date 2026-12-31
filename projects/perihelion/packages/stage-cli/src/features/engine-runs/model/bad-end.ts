import type { EngineRunFailed, EngineRunSignalled, EngineRunTimedOut } from '#src/features/engine-runs/model/engine-run-failures.ts';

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

/**
 * The line that names a run's result file.
 */
export const resultLine = (result: string) => {
  return `The run’s result: ${result}`;
};
