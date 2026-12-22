import { Array, Cause, Function, Match, Option, pipe, Predicate, Result, Schema, String, Struct } from 'effect';

import { ParseStop } from '#src/features/syntax/model/parse-result.ts';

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
 * An error in its own words; none for a value that is no error.
 */
const errorText = (cause: unknown) => {
  return Option.map(decodeThrownError(cause), ({ message, name }) => {
    return `${name}: ${message}`;
  });
};

/**
 * How the engine starts the message of the `SyntaxError` it throws for a pattern, before the pattern and why it is
 * wrong. Every pattern of the parser parses: a literal is checked as its module loads, and the one it builds, of a
 * heredoc's delimiter, escapes the text it takes. One that is refused as it is asked is therefore one the engine could
 * not compile there: the call stack ended meanwhile, for which it has several wordings, or the pattern is too long.
 */
const PATTERN_ERROR = 'Invalid regular expression: ';

/**
 * The most causes looked through for a limit: far more than errors name one another through, so that one that names
 * itself ends the search.
 */
const MOST_CAUSES = 16;

/**
 * What stands behind a thrown value: the cause of an error, or the defect in a `Cause`, which is what an error holds
 * that a Schema throws from a call without an Effect (`make`, `Schema.is`) where its check threw. Of several reasons in
 * a `Cause` it is the first defect: a failure beside it is an issue of the value, which a defect kept from being told
 * for certain, and `Cause.squash` would give that failure instead. A Schema's call runs in one fiber and ends at the
 * first defect, so it has no second.
 */
const behind = (cause: unknown) => {
  if (Cause.isCause(cause)) {
    return Result.getSuccess(Cause.findDefect(cause));
  }

  return Option.flatMapNullishOr(Option.liftPredicate(cause, Predicate.isError), Struct.get('cause'));
};

/**
 * A thrown value and the causes behind it, each the cause of the one before.
 */
const causesOf = (cause: unknown) => {
  return Array.unfold<readonly [Option.Option<unknown>, number], unknown>([Option.some(cause), MOST_CAUSES], ([current, left]) => {
    if (left === 0 || Option.isNone(current)) {
      return Option.none();
    }

    return Option.some([current.value, [behind(current.value), left - 1]]);
  });
};

/**
 * What was thrown, for a person who looks for its reason: the error at the bottom of its causes, and the one it was
 * thrown as where that is another. A Schema's call names itself alone ("Constructor adapter can only throw schema
 * issues") where a check or the engine threw inside it.
 */
export const thrownProblem = (cause: unknown) => {
  const errors = Array.getSomes(Array.map(causesOf(cause), errorText));

  if (!Array.isReadonlyArrayNonEmpty(errors)) {
    return 'a value that is no error';
  }

  const thrown = Array.headNonEmpty(errors);
  const bottom = Array.lastNonEmpty(errors);

  if (bottom === thrown) {
    return thrown;
  }

  return `${bottom} (thrown as ${thrown})`;
};

/**
 * The limit of the engine an error names itself, not through its cause.
 */
const ownLimit = (cause: unknown) => {
  if (cause instanceof RangeError) {
    return errorText(cause);
  }

  if (!(cause instanceof SyntaxError)) {
    return Option.none();
  }

  return pipe(
    cause.message,
    Option.liftPredicate(String.startsWith(PATTERN_ERROR)),
    // The pattern the message quotes may hold a text of the line, so only what stands after it is told.
    Option.flatMap(String.lastIndexOf(': ')),
    Option.map((index) => {
      return `SyntaxError${pipe(cause.message, String.slice(index))}`;
    }),
  );
};

/**
 * The limit of the engine a line exceeded, in the words of the error, where that is why the parser or a walk stopped:
 * a `RangeError`, which the engine throws where the call stack overflows on a line nested too deeply or a text grows
 * past what a string holds, or the `SyntaxError` of a pattern it could not compile ({@link PATTERN_ERROR}); also where
 * one stands behind the error thrown, as when the stack ends inside a call of a Schema ({@link behind}). None for a
 * defect: no code of the parser throws an error of its own that is one of these.
 */
export const engineLimit = (cause: unknown) => {
  return Array.findFirst(causesOf(cause), ownLimit);
};

/**
 * Why a parse stopped, from what was thrown.
 */
export const parseStop = (cause: unknown) => {
  return Option.match(engineLimit(cause), {
    onNone: () => {
      return ParseStop.make({
        kind: 'defect',
        problem: thrownProblem(cause),
      });
    },
    onSome: (problem) => {
      return ParseStop.make({
        kind: 'limit',
        problem,
      });
    },
  });
};

/**
 * What the failure of a parse that stopped says.
 */
export const parseStopMessage = ({ kind, problem }: ParseStop) => {
  return Match.value(kind).pipe(
    Match.when('limit', Function.constant('The command nests too deeply or grows too long to parse.')),
    Match.when('defect', () => {
      return `The parser stopped on ${problem}`;
    }),
    Match.exhaustive,
  );
};
