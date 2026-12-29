import { Array, Cause, ErrorReporter, type LogLevel, Option, pipe, Predicate } from 'effect';

/**
 * Whether a thrown value asks for a severity of its own.
 */
const isAsking = Predicate.hasProperty(ErrorReporter.severity);

/**
 * The severity a thrown value asks for, none where it asks for none:
 * Effect then gives `Info`, by which a crash would be no error.
 */
export const askedSeverity = (cause: unknown): Option.Option<LogLevel.Severity> => {
  return pipe(cause, Option.liftPredicate(isAsking), Option.map(ErrorReporter.getSeverity));
};

/**
 * What a reason of a cause was raised with, none for an interruption.
 */
const raisedBy = (reason: Cause.Reason<unknown>): Option.Option<unknown> => {
  if (Cause.isFailReason(reason)) {
    return Option.some(reason.error);
  }

  if (Cause.isDieReason(reason)) {
    return Option.some(reason.defect);
  }

  return Option.none();
};

/**
 * The severity of an error Effect reports of a cause. Effect says it without which of the errors it is of, so `Info`
 * is only taken as asked for where every one of them asks: one that does not is then no less than an error.
 */
export const reportedSeverity = (cause: Cause.Cause<unknown>, severity: LogLevel.Severity): Option.Option<LogLevel.Severity> => {
  const raised = pipe(cause.reasons, Array.map(raisedBy), Array.getSomes);

  if (severity === 'Info' && !Array.every(raised, isAsking)) {
    return Option.none();
  }

  return Option.some(severity);
};
