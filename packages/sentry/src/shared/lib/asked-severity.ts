import { Array, Cause, ErrorReporter, type LogLevel, Option, Predicate } from 'effect';

/**
 * Whether a thrown value asks for a severity of its own.
 */
const isAsking = Predicate.hasProperty(ErrorReporter.severity);

/**
 * Whether a failure or a defect of a cause asks for a severity of its own.
 */
const isAskingReason = (reason: Cause.Reason<unknown>) => {
  if (Cause.isFailReason(reason)) {
    return isAsking(reason.error);
  }

  return Cause.isDieReason(reason) && isAsking(reason.defect);
};

/**
 * The severity an error of a cause asks for, none where it asks for none: Effect then gives `Info`, by which a crash
 * would be no error.
 */
export const askedSeverity = (cause: Cause.Cause<unknown>, severity: LogLevel.Severity): Option.Option<LogLevel.Severity> => {
  if (Array.some(cause.reasons, isAskingReason)) {
    return Option.some(severity);
  }

  return Option.none();
};
