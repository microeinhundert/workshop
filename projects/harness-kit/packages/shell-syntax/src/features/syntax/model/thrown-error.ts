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
 * The most values looked at behind one thrown, itself included, each once, so that causes without end end the search. A
 * call of a Schema takes two of them, its error and the `Cause` in it: a limit is found below seven such calls inside
 * one another, or among the first fourteen defects of one.
 */
const MOST_CAUSES = 16;

/**
 * What stands behind a thrown value: the cause of an error, or every defect in a `Cause`, which is what an error holds
 * that a Schema throws from a call without an Effect (`make`, `Schema.is`) where its check threw. The first defect is
 * not always what threw: where Effect puts causes together (a finalizer, fibers side by side), it makes a defect of a
 * failure that stands before one.
 */
const lookBehind = (cause: unknown): readonly unknown[] => {
  if (Cause.isCause(cause)) {
    return Array.filterMap(cause.reasons, (reason) => {
      return Result.map(Result.liftPredicate(reason, Cause.isDieReason, Function.constVoid), Struct.get('defect'));
    });
  }

  return pipe(Option.liftPredicate(cause, Predicate.isError), Option.flatMapNullishOr(Struct.get('cause')), Option.toArray);
};

/**
 * What stands behind a thrown value ({@link lookBehind}); nothing for one that throws for whoever looks at it, as a
 * revoked proxy does. A caller hands this module any defect of its own code, so each look at one is guarded.
 */
const behind = Function.flow(Option.liftThrowable(lookBehind), Option.getOrElse(Array.empty<unknown>));

/**
 * Values without those that are one seen before them.
 */
const eachOnce = (values: readonly unknown[]) => {
  return Array.dedupeWith(values, (self, that) => {
    return self === that;
  });
};

/**
 * A thrown value and what stands behind it, the nearest first and each once, so that one that names itself takes a
 * single place of the {@link MOST_CAUSES}.
 */
const causesOf = (cause: unknown) => {
  return Array.unfold<readonly [readonly unknown[], number], unknown>([[cause], 0], ([found, place]) => {
    return pipe(
      Array.get(found, place),
      Option.filter(() => {
        return place < MOST_CAUSES;
      }),
      Option.map((current) => {
        return [current, [eachOnce([...found, ...behind(current)]), place + 1]];
      }),
    );
  });
};

/**
 * The most characters told of a value that is no error, and of an issue of a Schema, which may name as many places as
 * the value has.
 */
const LONGEST_VALUE = 300;

/**
 * A text cut at {@link LONGEST_VALUE}.
 */
const cut = (text: string) => {
  if (text.length <= LONGEST_VALUE) {
    return text;
  }

  return pipe(text, String.takeLeft(LONGEST_VALUE), String.concat('…'));
};

/**
 * An issue of a Schema in Effect's words, on one line: what was expected, and where. The issue formatted as a value
 * would be the Schema's tree with the code of its checks.
 */
const issueText = (issue: SchemaIssue.Issue) => {
  return pipe(SchemaIssue.makeFormatterDefault()(issue), String.replaceAll(/\s+/gu, ' '), cut);
};

/**
 * The formatted value of what is no error, or of what throws for whoever looks at it.
 */
const formatted = (cause: unknown) => {
  return Option.some(cut(Formatter.format(cause)));
};

/**
 * A thrown value or a cause in its own words: an error's, an issue's of a Schema, or the formatted value of anything
 * else. None for a `Cause`, whose defects speak for it. Throws where a look at the value does.
 */
const readWords = (cause: unknown) => {
  if (Cause.isCause(cause)) {
    return Option.none();
  }

  if (SchemaIssue.isIssue(cause)) {
    return Option.some(issueText(cause));
  }

  return Option.orElse(errorText(cause), () => {
    return formatted(cause);
  });
};

/**
 * A thrown value or a cause in its own words ({@link readWords}), or what Effect's formatter says of a value that
 * throws for whoever looks at it.
 */
const wordsOf = (cause: unknown) => {
  return pipe(
    cause,
    Option.liftThrowable(readWords),
    Option.getOrElse(() => {
      return formatted(cause);
    }),
  );
};

/**
 * What was thrown, for a person who looks for its reason: every value at the bottom of its causes, and the error it was
 * thrown as where that is another. A Schema's call names itself alone ("Constructor adapter can only throw schema
 * issues") where a check or the engine threw inside it.
 */
export const thrownProblem = (cause: unknown) => {
  const causes = causesOf(cause);
  const thrown = pipe(Array.findFirst(causes, wordsOf), Option.getOrElse(Function.constant('a value that says nothing')));

  const bottom = Array.filter(causes, (value) => {
    return Array.every(behind(value), (held) => {
      return held === value;
    });
  });

  const reasons = pipe(bottom, Array.map(wordsOf), Array.getSomes, Array.dedupe);

  if (Array.isReadonlyArrayEmpty(reasons) || Array.contains(reasons, thrown)) {
    return thrown;
  }

  return `${Array.join(reasons, '; ')} (thrown as ${thrown})`;
};

/**
 * The limit of the engine an error names itself, not through its cause. Throws where a look at the value does.
 */
const readLimit = (cause: unknown) => {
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
 * The limit an error names itself ({@link readLimit}), none for a value that throws for whoever looks at it.
 */
const ownLimit = Function.flow(Option.liftThrowable(readLimit), Option.flatten);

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
