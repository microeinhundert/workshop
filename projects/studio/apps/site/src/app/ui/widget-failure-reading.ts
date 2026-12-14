import { Array, ErrorReporter, Function, Option, pipe, Predicate, Record, Schema, String, Tuple } from 'effect';

import {
  MAX_WIDGET_ATTRIBUTE_NAME_LENGTH,
  MAX_WIDGET_ATTRIBUTE_TEXT_LENGTH,
  MAX_WIDGET_ATTRIBUTES,
  MAX_WIDGET_NAME_LENGTH,
  MAX_WIDGET_STACK_LENGTH,
  type WidgetFailureAttributes,
  type WidgetFailureReport,
  type WidgetFailureSource,
} from '#src/shared/model/widget-failure-report.ts';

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
 * A value a failure tells its error reporters that a report can carry: a text, a finite number or a flag.
 */
const AttributeValueSchema = Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]);

/**
 * Reads an attribute value a report can carry; none for any other value.
 */
const readAttributeValue = Schema.decodeUnknownOption(AttributeValueSchema);

/**
 * An attribute value as a report carries it: a text cut to {@link MAX_WIDGET_ATTRIBUTE_TEXT_LENGTH} characters, any
 * other value as it is.
 */
const reportedValueOf = (value: typeof AttributeValueSchema.Type): WidgetFailureAttributes[string] => {
  if (Predicate.isString(value)) {
    return String.slice(value, 0, MAX_WIDGET_ATTRIBUTE_TEXT_LENGTH);
  }

  return value;
};

/**
 * The attributes a failure tells its error reporters, as a report carries them: the first
 * {@link MAX_WIDGET_ATTRIBUTES} with a short enough name and a scalar value; none when it gives none.
 */
const attributesOf = (cause: unknown): Option.Option<WidgetFailureAttributes> => {
  if (!Predicate.isObject(cause)) {
    return Option.none();
  }

  const attributes = pipe(
    Record.toEntries(ErrorReporter.getAttributes(cause)),
    Array.filter(([name]) => {
      return name.length <= MAX_WIDGET_ATTRIBUTE_NAME_LENGTH;
    }),
    Array.flatMap(([name, value]) => {
      return pipe(
        readAttributeValue(value),
        Option.map((read) => {
          return Tuple.make(name, reportedValueOf(read));
        }),
        Option.toArray,
      );
    }),
    Array.take(MAX_WIDGET_ATTRIBUTES),
  );

  if (Array.isReadonlyArrayEmpty(attributes)) {
    return Option.none();
  }

  return Option.some(Record.fromEntries(attributes));
};

/**
 * The report of a failure: its type and where it was caught, with its stack, without its message and at most
 * {@link MAX_WIDGET_STACK_LENGTH} characters, when it has one.
 */
const reportOf = (source: WidgetFailureSource, cause: unknown, failure: CaughtFailure): WidgetFailureReport => {
  const report = {
    errorType: errorTypeOf(cause, failure),
    source,
    ...Option.match(attributesOf(cause), {
      onNone: Function.constant({}),
      onSome: (attributes) => {
        return {
          attributes,
        };
      },
    }),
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
 * The report of a failure the widget caught: its error type, where it was caught, its stack and the attributes it tells
 * its error reporters, and never its message.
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
