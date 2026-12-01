import type { Runtime } from 'effect';

/**
 * Ends the process with the given exit code; the command line passes one that waits for standard output to flush.
 */
export type ExitProcess = (code: number) => void;

/**
 * The given teardown, followed by ending the process with its exit code, success included. Node's `runMain` ends the
 * process itself only for a code other than 0, and otherwise waits for the event loop to empty: a configuration module
 * that leaves a timer, an interval or a socket open would hold every hook that allows its call until Claude Code kills
 * it at its own timeout.
 */
export const exitingTeardown = (teardown: Runtime.Teardown, exitProcess: ExitProcess): Runtime.Teardown => {
  return (exit, onExit) => {
    teardown(exit, (code) => {
      onExit(code);
      exitProcess(code);
    });
  };
};
