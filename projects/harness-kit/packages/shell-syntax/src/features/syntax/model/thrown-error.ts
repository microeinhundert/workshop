import { Function, Match, Option, Predicate, Schema } from 'effect';

/**
 * What is read of an error thrown while the parser or a walk ran: its name and message.
 */
const ThrownErrorSchema = Schema.Struct({
  message: Schema.String,
  name: Schema.String,
});

/**
 * The name and message of a thrown value, when it is an `Error`.
 */
const decodeThrownError = Schema.decodeUnknownOption(ThrownErrorSchema);

/**
 * Why a parse stopped on a thrown value: a `RangeError`, which is the call stack overflowing on a text nested too
 * deeply, or any other error, named with its message.
 */
export const parseStopMessage = (cause: unknown) => {
  return Option.match(decodeThrownError(cause), {
    onNone: Function.constant('The parser stopped on a value thrown while it ran.'),
    onSome: ({ message, name }) => {
      return Match.value(name).pipe(
        Match.when('RangeError', Function.constant('The command is nested too deeply to parse.')),
        Match.orElse(() => {
          return `The parser stopped on ${name}: ${message}`;
        }),
      );
    },
  });
};

/**
 * Whether a walk stopped because of the line and not of a defect: a `RangeError`, which the engine throws where the
 * call stack overflows on a line nested too deeply, or a text grows past what a string holds; also where one is the
 * cause of the error thrown, as when it overflows inside a Schema's check. No code of the parser throws one of its own.
 */
export const exceedsLimits = (cause: unknown): boolean => {
  if (cause instanceof RangeError) {
    return true;
  }

  return Predicate.isError(cause) && exceedsLimits(cause.cause);
};
