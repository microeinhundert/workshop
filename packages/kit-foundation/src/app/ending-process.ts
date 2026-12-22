import { Array, Cause, Function, Option, pipe } from 'effect';

/**
 * Ends the process with the given exit code, running a last step right before; a kit's command line passes
 * `exitProcess`, a test a stand-in.
 */
export type ExitProcess = (code: number, beforeExit?: () => void) => void;

/**
 * A signal that asks a process to end: its terminal closed, a person's Ctrl+C, or a caller that stops it.
 */
type EndingSignal = 'SIGHUP' | 'SIGINT' | 'SIGTERM';

/**
 * Every signal that asks a process to end.
 */
const ENDING_SIGNALS: readonly EndingSignal[] = ['SIGHUP', 'SIGINT', 'SIGTERM'];

/**
 * An output of a process: a write calls back once everything written to it has flushed.
 */
interface ProcessOutput {
  readonly write: (text: string, flushed?: () => void) => void;
}

/**
 * What {@link endingProcess} uses of the process it ends: Node's `process`, or a stand-in of a test.
 */
interface EndedProcess {
  readonly exit: (code: number) => void;
  /**
   * The code the process takes where it ends of itself.
   */
  exitCode?: NodeJS.Process['exitCode'];
  readonly on: {
    (event: 'uncaughtException', listener: (error: Error) => void): void;
    (signal: EndingSignal, listener: () => void): void;
  };
  readonly stderr: ProcessOutput & {
    readonly on: (event: 'error', listener: () => void) => void;
  };
  readonly stdout: ProcessOutput;
}

/**
 * What a defect says, or that it cannot be read where reading it throws, as a getter of what was thrown may.
 */
const told = (defect: Cause.Cause<never>) => {
  return pipe(defect, Option.liftThrowable(Cause.pretty), Option.getOrElse(Function.constant('An exception that cannot be read came while the process ended.')));
};

/**
 * Reports a defect that comes once the process is ending, on standard error.
 */
const reportLate = (ended: EndedProcess, defect: Cause.Cause<never>) => {
  ended.stderr.write(`${told(defect)}\n`);
};

/**
 * Ends a process with the given code. A listener to the exit that throws is reported and stops the end once: Node
 * ends the second time without the listeners.
 */
const endProcess = (ended: EndedProcess, code: number) => {
  try {
    ended.exit(code);
  } catch (error) {
    reportLate(ended, Cause.die(error));
    ended.exit(code);
  }
};

/**
 * The end of a process with a given code once its standard output and standard error have flushed. An exception that
 * comes too late to be caught is reported on standard error, where that still has a reader, and leaves the code as it
 * is.
 */
export const endingProcess = (ended: EndedProcess): ExitProcess => {
  return (code, beforeExit) => {
    // The code is decided, and a hook that blocks with 2 lets its tool call run on any other. While the outputs flush,
    // Node would end the process with 0 where the event loop empties, with 1 on an exception that nothing catches, and
    // without a code on SIGHUP, SIGINT and SIGTERM, which `runMain` does not listen to by then: each ends it with the
    // code instead. These signals end the wait at once, and are listened to until the end, so a second one takes no
    // code away either.
    ended.exitCode = code;
    ended.on('uncaughtException', (error) => {
      reportLate(ended, Cause.die(error));
    });

    // A write to a standard error whose reader has gone fails as an event, which is an exception where nothing listens:
    // the report of one would fail again, and be reported again, until the outputs have flushed.
    ended.stderr.on('error', Function.constVoid);

    Array.forEach(ENDING_SIGNALS, (signal) => {
      ended.on(signal, () => {
        endProcess(ended, code);
      });
    });

    ended.stdout.write('', () => {
      ended.stderr.write('', () => {
        try {
          beforeExit?.();
        } catch (error) {
          reportLate(ended, Cause.die(error));
        } finally {
          endProcess(ended, code);
        }
      });
    });
  };
};
