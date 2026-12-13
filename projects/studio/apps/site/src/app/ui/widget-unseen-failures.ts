import { Array, Cause, ErrorReporter, Option, pipe, Predicate } from 'effect';

/**
 * Picks out the failures of a cause that the widget has not reported yet.
 */
export type UnseenFailures = (cause: Cause.Cause<unknown>) => readonly unknown[];

/**
 * The value one reason of a cause fails with: the error of a failure or the defect of a death, and none for an
 * interruption.
 */
const failureOf = (reason: Cause.Reason<unknown>): Option.Option<unknown> => {
  if (Cause.isInterruptReason(reason)) {
    return Option.none();
  }

  if (Cause.isFailReason(reason)) {
    return Option.some(reason.error);
  }

  return Option.some(reason.defect);
};

/**
 * Every failure a cause carries, except interruptions and the values marked with `ErrorReporter.ignore`.
 */
const failuresOf = (cause: Cause.Cause<unknown>) => {
  return pipe(cause.reasons, Array.map(failureOf), Array.getSomes, Array.filter(Predicate.not(ErrorReporter.isIgnored)));
};

/**
 * Picks out each failure of a cause once, as `ErrorReporter.make` does: an object counts as seen by its identity, since
 * Effect's own sets compare objects by their fields, and every `Error` has none of its own.
 */
export const makeUnseenFailures = (): UnseenFailures => {
  const seen = new WeakSet<object>();

  /**
   * Whether the value a cause fails with is reported for the first time, marking it as seen.
   */
  const firstSeen = (cause: unknown) => {
    if (!Predicate.isObject(cause)) {
      return true;
    }

    if (seen.has(cause)) {
      return false;
    }

    seen.add(cause);

    return true;
  };

  return (cause) => {
    return Array.filter(failuresOf(cause), firstSeen);
  };
};
