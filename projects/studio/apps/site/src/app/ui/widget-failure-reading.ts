import { Function, Option, pipe, Predicate, Schema, String } from 'effect';

import { MAX_WIDGET_NAME_LENGTH, MAX_WIDGET_STACK_LENGTH, type WidgetFailureReport, type WidgetFailureSource } from '#src/shared/model/widget-failure-report.ts';

/**
 * The error type of a failure that names none.
 */
const UNKNOWN_TYPE = 'Unknown';

/**
 * What the widget reads of a caught failure: the class name of an error, its message (to remove it from the stack) and
 * its stack.
 */
const CaughtFailureSchema = Schema.Struct({
  message: Schema.optionalKey(Schema.String),
  name: Schema.optionalKey(Schema.NonEmptyString),
  stack: Schema.optionalKey(Schema.String),
});

/**
 * A caught failure as the widget reads it.
 */
type CaughtFailure = typeof CaughtFailureSchema.Type;

/**
 * Reads a caught value as a failure; none when it is no object or names no type the way an error does.
 */
const readCaught = Schema.decodeUnknownOption(CaughtFailureSchema);

/**
 * The tag a tagged failure names itself by, as every Studio failure does; none for a value with no tag.
 */
const tagOf = (cause: unknown) => {
  if (!Predicate.hasProperty(cause, '_tag') || !Predicate.isString(cause._tag) || String.isEmpty(cause._tag)) {
    return Option.none<string>();
  }

  return Option.some(cause._tag);
};

/**
 * The error type of a failure: its tag, else its class name, at most {@link MAX_WIDGET_NAME_LENGTH} characters.
 */
const errorTypeOf = (cause: unknown, failure: CaughtFailure) => {
  return pipe(
    tagOf(cause),
    Option.orElse(() => {
      return Option.fromUndefinedOr(failure.name);
    }),
    Option.map(String.slice(0, MAX_WIDGET_NAME_LENGTH)),
    Option.getOrElse(Function.constant(UNKNOWN_TYPE)),
  );
};

/**
 * A stack with every occurrence of the failure's message removed: a V8 stack starts with the message, and the message
 * may carry what the user typed or uploaded.
 */
const withoutMessage = (failure: CaughtFailure, stack: string) => {
  if (Predicate.isUndefined(failure.message) || String.isEmpty(failure.message)) {
    return stack;
  }

  return pipe(stack, String.replaceAll(failure.message, ''));
};

/**
 * The report of a failure: its type and where it was caught, with its stack, without its message and at most
 * {@link MAX_WIDGET_STACK_LENGTH} characters, when it has one.
 */
const reportOf = (source: WidgetFailureSource, cause: unknown, failure: CaughtFailure): WidgetFailureReport => {
  const report = {
    errorType: errorTypeOf(cause, failure),
    source,
  };

  if (Predicate.isUndefined(failure.stack)) {
    return report;
  }

  return {
    ...report,
    stack: pipe(withoutMessage(failure, failure.stack), String.slice(0, MAX_WIDGET_STACK_LENGTH)),
  };
};

/**
 * The report of a failure the widget caught: its error type, where it was caught and its stack, and never its message.
 * A value that is no error is reported as `Unknown`, without a stack.
 */
export const readWidgetFailure = (source: WidgetFailureSource, cause: unknown): WidgetFailureReport => {
  return Option.match(readCaught(cause), {
    onNone: () => {
      return {
        errorType: UNKNOWN_TYPE,
        source,
      };
    },
    onSome: (failure) => {
      return reportOf(source, cause, failure);
    },
  });
};
