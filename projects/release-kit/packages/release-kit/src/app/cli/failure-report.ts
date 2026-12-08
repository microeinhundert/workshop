import { Cause, Console, Effect, Predicate, Runtime } from 'effect';

/**
 * Whether a cause ended in something other than an interruption.
 */
const isNotInterruptionOnly = Predicate.not(Cause.hasInterruptsOnly);

/**
 * Whether nothing has reported the cause's error yet: `Command.run` marks the failures it printed itself (one with a
 * `CliError.userMessage`, a usage error) with `Runtime.errorReported`; a defect or any other failure is unmarked.
 */
const isUnreported = (cause: Cause.Cause<unknown>) => {
  return cause.pipe(Cause.squash, Runtime.getErrorReported);
};

/**
 * Whether a cause ended the program in a failure or defect that nothing has reported yet.
 */
const isUnreportedFailure = Predicate.and(isNotInterruptionOnly, isUnreported);

/**
 * Runs the provided program with a defect, or a failure the command line did not print, written to standard error as
 * Effect prints a cause, so that no run ends with 1 in silence. Pass `disableErrorReporting: true` to `runMain`, whose
 * own report is a log line on standard output, where the `plan` command's JSON goes.
 */
export const withFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapCause(program, (cause) => {
    if (!isUnreportedFailure(cause)) {
      return Effect.void;
    }

    return cause.pipe(Cause.pretty, Console.error);
  });
};
