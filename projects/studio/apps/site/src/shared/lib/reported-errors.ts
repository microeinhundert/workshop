import { type ErrorReporter, HashSet, Record } from 'effect';

import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';
import { WidgetFailureTagSchema } from '#src/shared/model/widget-failure-tags.ts';

/**
 * Built-in error names that are safe to report; any other name could carry user data and is reported as `Unknown`.
 */
const REPORTED_ERROR_NAMES = HashSet.make('Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'URIError', 'EvalError');

/**
 * The tags of the failures Studio classifies, which a caller can meet: a reported error that carries one as its name
 * is such a failure rather than a defect. The reporters are handed an `Error` rebuilt from the failure, which keeps its
 * tag as its name.
 */
const STUDIO_FAILURE_TAGS = HashSet.fromIterable(Record.keys(StudioFailureSchema.cases));

/**
 * The tags a failure keeps in telemetry that leaves the Worker: those of the failures Studio classifies and those of
 * the failures the widget reports ({@link WidgetFailureTagSchema}).
 */
const EXPORTED_FAILURE_TAGS = HashSet.union(STUDIO_FAILURE_TAGS, HashSet.fromIterable(WidgetFailureTagSchema.literals));

/**
 * What an error reporter is told of one reported error, as `ErrorReporter.make` hands it.
 */
export type ReportedError = Parameters<Parameters<typeof ErrorReporter.make>[0]>[0];

/**
 * An error name as it may leave the Worker: a built-in class keeps its name, and any other becomes `Unknown`.
 */
const builtInErrorName = (name: string) => {
  if (!HashSet.has(REPORTED_ERROR_NAMES, name)) {
    return 'Unknown';
  }

  return name;
};

/**
 * Names a reported error by its class when it is a built-in one, and `Unknown` otherwise; its message is never
 * reported because it may carry URLs, payloads or credentials.
 */
export const reportedErrorType = (error: Error) => {
  return builtInErrorName(error.name);
};

/**
 * Whether a reported error is a failure Studio classifies.
 */
export const isStudioFailure = (error: Error) => {
  return HashSet.has(STUDIO_FAILURE_TAGS, error.name);
};

/**
 * Names an error in telemetry that leaves the Worker by its type alone: a failure Studio classifies or the widget
 * reports keeps its tag, a built-in class its name, and any other name, which could carry user data, becomes `Unknown`.
 */
export const exportedErrorName = (name: string) => {
  if (HashSet.has(EXPORTED_FAILURE_TAGS, name)) {
    return name;
  }

  return builtInErrorName(name);
};

/**
 * Whether a reported error is an expected failure rather than a defect: a failure Studio classifies, or any error its
 * class marks `Warn`.
 */
export const isExpectedFailure = ({ error, severity }: ReportedError) => {
  return isStudioFailure(error) || severity === 'Warn';
};
