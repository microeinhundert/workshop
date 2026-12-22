import { Cause, type Runtime } from 'effect';

/**
 * Ends the process with the given exit code, running a last step right before; a kit's command line passes
 * {@link exitProcess}, a test a stand-in.
 */
export type ExitProcess = (code: number, beforeExit?: () => void) => void;

/**
 * Reports a defect that comes once the process is ending, on standard error.
 */
const reportLate = (defect: Cause.Cause<never>) => {
  globalThis.process.stderr.write(`${Cause.pretty(defect)}\n`);
};

/**
 * Ends the process with the given code once standard output and standard error have flushed, so a kit's answer (a
 * hook's JSON, a plan) and its report are never cut off by the exit, even where writes to a pipe are asynchronous
 * (macOS). A reader that has gone ends the wait; one that keeps the pipe open and never reads holds the process, as it
 * holds any tool, until it reads or the process is stopped. An exception that comes too late to be caught is reported
 * on standard error and leaves the code as it is. It reads Node's `process` global rather than importing
 * `node:process`, whose module facade reads every property of `process`, standard input included, when it loads.
 */
export const exitProcess: ExitProcess = (code, beforeExit) => {
  // The code is decided and survives every way the process can end from here on, since a hook that blocks with 2 lets
  // its tool call run on any other code: Node would end the process with 0 where the event loop empties first, and with
  // 1 on an exception that nothing catches.
  globalThis.process.exitCode = code;
  globalThis.process.on('uncaughtException', (error) => {
    reportLate(Cause.die(error));
  });

  globalThis.process.stdout.write('', () => {
    globalThis.process.stderr.write('', () => {
      try {
        beforeExit?.();
      } catch (error) {
        reportLate(Cause.die(error));
      } finally {
        globalThis.process.exit(code);
      }
    });
  });
};

/**
 * The given teardown, followed by ending the process with its exit code, success included. Node's `runMain` ends the
 * process itself, at once, only for a code other than 0, and otherwise waits for the event loop to empty: what has not
 * flushed would be lost, and a configuration module that leaves a timer, an interval or a socket open would hold the
 * kit's caller (a hook, a job's step) until it times out. So `runMain` hears of the code only right before the end.
 */
export const exitingTeardown = (teardown: Runtime.Teardown, end: ExitProcess): Runtime.Teardown => {
  return (exit, onExit) => {
    teardown(exit, (code) => {
      end(code, () => {
        onExit(code);
      });
    });
  };
};
