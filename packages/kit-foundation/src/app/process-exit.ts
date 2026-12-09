import type { Runtime } from 'effect';

/**
 * Ends the process with the given exit code; a kit's command line passes {@link exitProcess}, a test a stand-in.
 */
export type ExitProcess = (code: number) => void;

/**
 * Ends the process with the given code once standard output has flushed, so a kit's answer (a hook's JSON, a plan) is
 * never cut off by the exit, even where writes to a pipe are asynchronous (macOS). It reads Node's `process` global
 * rather than importing `node:process`, whose module facade reads every property of `process`, standard input included,
 * when it loads.
 */
export const exitProcess: ExitProcess = (code) => {
  globalThis.process.stdout.write('', () => {
    globalThis.process.exit(code);
  });
};

/**
 * The given teardown, followed by ending the process with its exit code, success included. Node's `runMain` ends the
 * process itself only for a code other than 0, and otherwise waits for the event loop to empty: a configuration module
 * that leaves a timer, an interval or a socket open would hold the kit's caller (a hook, a job's step) until it times
 * out.
 */
export const exitingTeardown = (teardown: Runtime.Teardown, end: ExitProcess): Runtime.Teardown => {
  return (exit, onExit) => {
    teardown(exit, (code) => {
      onExit(code);
      end(code);
    });
  };
};
