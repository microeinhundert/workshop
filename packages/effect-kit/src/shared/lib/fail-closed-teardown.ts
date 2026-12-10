// @node-only: ends a command line's process, which a browser has none of.

import { Array, Cause, Context, Exit, Function, Number, Option, pipe, Predicate, Runtime } from 'effect';
import { CliError } from 'effect/cli';

/**
 * The exit code of every outcome that is not a success and names no code of its own: a caller that reads 0 as "passed"
 * and 1 as "refused" reads 2 as "could not tell".
 */
const UNKNOWN_FAILURE = 2;

/**
 * Whether a failure names the exit code its process ends with, through Effect's `Runtime.errorExitCode` marker.
 */
const hasExitCode = Predicate.hasProperty(Runtime.errorExitCode);

/**
 * Whether a failure names its own exit code: it has the marker and is not one of the command line's usage errors, whose
 * marker says 1 (or 0 for a help request), which a caller would read as "refused" or "passed".
 */
const namesExitCode = Predicate.and(hasExitCode, Predicate.not(CliError.isCliError));

/**
 * The exit code an interruption names with Effect's `Runtime.InterruptExitCode` annotation, the largest when several
 * do; {@link UNKNOWN_FAILURE} when none does.
 */
const interruptExitCode = (cause: Cause.Cause<unknown>) => {
  const codes = Array.getSomes(
    Array.map(cause.reasons, (reason) => {
      return Option.fromUndefinedOr(Context.getOrUndefined(Cause.reasonAnnotations(reason), Runtime.InterruptExitCode));
    }),
  );

  return pipe(codes, Option.liftPredicate(Array.isArrayNonEmpty), Option.map(Array.max(Number.Order)), Option.getOrElse(Function.constant(UNKNOWN_FAILURE)));
};

/**
 * The exit code of a failed outcome: the one its failure names with the `Runtime.errorExitCode` marker, or its
 * interruption with the `Runtime.InterruptExitCode` annotation, else {@link UNKNOWN_FAILURE}; a usage error of the
 * command line gives {@link UNKNOWN_FAILURE} whatever its marker says.
 */
const failureExitCode = (cause: Cause.Cause<unknown>): number => {
  if (Cause.hasInterruptsOnly(cause)) {
    return interruptExitCode(cause);
  }

  const failure = Cause.squash(cause);

  if (namesExitCode(failure)) {
    return Runtime.getErrorExitCode(failure);
  }

  return UNKNOWN_FAILURE;
};

/**
 * The teardown of a command line whose exit code is read as an answer: 0 on success, and 2 for every other outcome (a
 * usage error, a defect, an interruption, a failure that names no code), because `defaultTeardown` ends a usage error
 * with 1, which reads as "refused", and a bare help request with 0, which reads as "passed". A failure that names its
 * exit code with Effect's `Runtime.errorExitCode` marker ends with that code, which only the command's own failures
 * raise, and so does an interruption annotated with `Runtime.InterruptExitCode`.
 */
export const failClosedTeardown: Runtime.Teardown = (exit, onExit) => {
  if (Exit.isSuccess(exit)) {
    onExit(0);

    return;
  }

  onExit(failureExitCode(exit.cause));
};
