import { Array, Cause, Formatter, Function, Match, Option, pipe, Predicate, Result, Schema, SchemaIssue, String, Struct } from 'effect';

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
 * The most values looked at behind one thrown, itself included: far more than errors name one another through, so that
 * one that names itself ends the search.
 */
const MOST_CAUSES = 16;

/**
 * What stands behind a thrown value: the cause of an error, or every defect in a `Cause`, which is what an error holds
 * that a Schema throws from a call without an Effect (`make`, `Schema.is`) where its check threw. The first defect is
 * not always what threw: where Effect puts causes together (a finalizer, fibers side by side), it makes a defect of a
 * failure that stands before one.
 */
const behind = (cause: unknown): readonly unknown[] => {
  if (Cause.isCause(cause)) {
    return Array.filterMap(cause.reasons, (reason) => {
      return Result.map(Result.liftPredicate(reason, Cause.isDieReason, Function.constVoid), Struct.get('defect'));
    });
  }

  return pipe(Option.liftPredicate(cause, Predicate.isError), Option.flatMapNullishOr(Struct.get('cause')), Option.toArray);
};

/**
 * A thrown value and what stands behind it, the nearest first, so that a value that names itself does not keep the
 * search from those beside it.
 */
const causesOf = (cause: unknown) => {
  return Array.unfold<readonly [readonly unknown[], number], unknown>([[cause], MOST_CAUSES], ([waiting, left]) => {
    if (left === 0 || !Array.isReadonlyArrayNonEmpty(waiting)) {
      return Option.none();
    }

    const current = Array.headNonEmpty(waiting);

    return Option.some([current, [[...Array.tailNonEmpty(waiting), ...behind(current)], left - 1]]);
  });
};

/**
 * The most characters told of an issue of a Schema, which may name as many places as the value has.
 */
const LONGEST_VALUE = 300;

/**
 * An issue of a Schema in Effect's words, on one line: what was expected, and where. The issue formatted as a value
 * would be the Schema's tree with the code of its checks.
 */
const issueText = (issue: SchemaIssue.Issue) => {
  const text = pipe(SchemaIssue.makeFormatterDefault()(issue), String.replaceAll(/\s+/gu, ' '));

  if (text.length <= LONGEST_VALUE) {
    return text;
  }

  return pipe(text, String.takeLeft(LONGEST_VALUE), String.concat('…'));
};

/**
 * A thrown value or a cause in its own words: an error's, an issue's of a Schema, or the formatted value of anything
 * else. None for a `Cause`, whose defects speak for it.
 */
const wordsOf = (cause: unknown) => {
  if (Cause.isCause(cause)) {
    return Option.none();
  }

  if (SchemaIssue.isIssue(cause)) {
    return Option.some(issueText(cause));
  }

  return Option.orElseSome(errorText(cause), () => {
    return Formatter.format(cause);
  });
};

/**
 * What was thrown, for a person who looks for its reason: what stands at the bottom of its causes, and the error it was
 * thrown as where that is another. A Schema's call names itself alone ("Constructor adapter can only throw schema
 * issues") where a check or the engine threw inside it.
 */
export const thrownProblem = (cause: unknown) => {
  const words = Array.getSomes(Array.map(causesOf(cause), wordsOf));

  if (!Array.isReadonlyArrayNonEmpty(words)) {
    return 'a value that says nothing';
  }

  const thrown = Array.headNonEmpty(words);
  const bottom = Array.lastNonEmpty(words);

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
