import { Cause, Console, Effect, Predicate, References, Runtime } from 'effect';

/**
 * Whether a cause ended in something other than an interruption.
 */
const isNotInterruptionOnly = Predicate.not(Cause.hasInterruptsOnly);

/**
 * Whether nothing has reported the cause's error yet: `Command.run` marks the errors it printed itself (a refusal's
 * message, the help) with `Runtime.errorReported`; a defect or any other failure is unmarked.
 */
const isUnreported = (cause: Cause.Cause<unknown>) => {
  return cause.pipe(Cause.squash, Runtime.getErrorReported);
};

/**
 * Whether a cause ended the program in a failure or defect that nothing has reported yet.
 */
const isUnreportedFailure = Predicate.and(isNotInterruptionOnly, isUnreported);

/**
 * Writes a cause that ended the program and that nothing has reported yet to standard error, the cause that
 * `Runtime.makeRunMain` would log to standard output. A hook's report is what the agent reads to fix the call, so it
 * keeps the whole cause, unlike a log line, which names only its event.
 */
const reportFailure = (cause: Cause.Cause<unknown>) => {
  if (isUnreportedFailure(cause)) {
    return cause.pipe(Cause.pretty, Console.error);
  }

  return Effect.void;
};

/**
 * Runs the program with the defect or failure that ends it written to standard error, where Claude Code shows a
 * blocking hook's output to the agent, unless the command line printed it already; its logs go there too, keeping
 * standard output for the hook's answer. Pass `disableErrorReporting: true` to `runMain`, whose own report is a log
 * line on standard output, which Claude Code does not show for a hook that blocks.
 */
export const withFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return program.pipe(Effect.tapCause(reportFailure), Effect.provideService(References.LogToStderr, true));
};
