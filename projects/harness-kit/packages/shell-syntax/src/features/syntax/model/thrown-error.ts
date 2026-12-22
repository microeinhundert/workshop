import { Function, Match, Option, Schema } from 'effect';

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
 * Whether a walk stopped because of the line and not of a defect: a `RangeError`, the call stack overflowing on a line
 * nested too deeply, or a text growing past what a string holds.
 */
export const exceedsLimits = (cause: unknown) => {
  return Option.exists(decodeThrownError(cause), ({ name }) => {
    return name === 'RangeError';
  });
};
