import { Array, Cause, Formatter, Function, Option, pipe, Predicate, Record, Result, Schema, SchemaIssue, String, Struct } from 'effect';

/**
 * The properties of an error its name and message already say, or that a message leaves out: its tag, its stack and
 * its cause.
 */
const NAMED_PROPERTIES = ['_tag', 'cause', 'message', 'name', 'stack'];

/**
 * Reads the own fields of an error as a record of values by name.
 */
const decodeFields = Schema.decodeUnknownOption(Schema.Record(Schema.String, Schema.Unknown));

/**
 * Whether a field of an error is told by nothing but its name: one of {@link NAMED_PROPERTIES}, or the marker of a type
 * of Effect.
 */
const isUntold = (key: string) => {
  return Array.contains(NAMED_PROPERTIES, key) || pipe(key, String.startsWith('~effect/'));
};

/**
 * An error's own fields beyond those its name and message say, each as `name=value`. A text field its message already
 * holds (an adapter's call names its adapter and operation) is left out, and so is an issue of a Schema, which the
 * message of a `SchemaError` tells; an error whose message it repeats, as the reason of a `PlatformError`, is told by
 * its tag.
 */
const ownFields = (error: Error) => {
  return pipe(
    decodeFields(error),
    Option.getOrElse(Record.empty<string, unknown>),
    Record.map((value) => {
      return pipe(
        Option.liftPredicate(value, Predicate.isError),
        Option.filter(({ message }) => {
          return pipe(error.message, String.includes(message));
        }),
        Option.filter(Predicate.hasProperty('_tag')),
        Option.match({
          onNone: Function.constant(value),
          onSome: Struct.get('_tag'),
        }),
      );
    }),
    Record.filter((value, key) => {
      if (isUntold(key) || SchemaIssue.isIssue(value)) {
        return false;
      }

      return !Predicate.isString(value) || !pipe(error.message, String.includes(value));
    }),
    Record.collect((key, value) => {
      return `${key}=${Predicate.isString(value) ? value : Formatter.format(value)}`;
    }),
  );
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
 * A thrown value in its own words: an error's name and message, an issue's of a Schema, or the formatted value of
 * anything else.
 */
const wordsOf = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return `${cause.name}: ${cause.message}`;
  }

  if (SchemaIssue.isIssue(cause)) {
    return issueText(cause);
  }

  return cut(Formatter.format(cause));
};

/**
 * What an error holds that its message does not say: the issue a Schema's `make` throws an error for ("Schema
 * validation failed"), or the defects of an Effect `Cause`, which a Schema's call without an Effect puts into an error
 * that names only itself where a check or the engine threw inside it ("Constructor adapter can only throw schema
 * issues"), all of them, since Effect makes a defect of a failure it puts before one; or the system's error behind a
 * `PlatformError`. Any other cause is left out, since a failure's own message speaks for it.
 */
const heldCauses = (error: Error): readonly unknown[] => {
  const { cause } = error;

  if (SchemaIssue.isIssue(cause) || (Predicate.isTagged(error, 'PlatformError') && Predicate.isError(cause))) {
    return [cause];
  }

  if (!Cause.isCause(cause)) {
    return [];
  }

  return Array.filterMap(cause.reasons, (reason) => {
    return Result.map(Result.liftPredicate(reason, Cause.isDieReason, Function.constVoid), Struct.get('defect'));
  });
};

/**
 * The most causes of an error that are told.
 */
const MOST_CAUSES = 5;

/**
 * What an error holds ({@link heldCauses}), each as `cause=<its words>` and once, and how many more there are.
 */
const causeFields = (error: Error) => {
  const causes = Array.dedupe(Array.map(heldCauses(error), wordsOf));

  const told = Array.map(Array.take(causes, MOST_CAUSES), (words) => {
    return `cause=${words}`;
  });

  if (causes.length <= MOST_CAUSES) {
    return told;
  }

  return Array.append(told, `and ${causes.length - MOST_CAUSES} more`);
};

/**
 * A thrown value in its own words with what it holds; none where a look at it throws, as every one at a revoked proxy
 * does.
 */
const fullProblem = Option.liftThrowable((cause: unknown) => {
  const named = wordsOf(cause);

  if (!Predicate.isError(cause)) {
    return named;
  }

  const fields = [...causeFields(cause), ...ownFields(cause)];

  if (Array.isReadonlyArrayEmpty(fields)) {
    return named;
  }

  return pipe(named, String.concat(` (${Array.join(fields, ', ')})`));
});

/**
 * A thrown value in its own words alone; none where a look at it throws.
 */
const ownWords = Option.liftThrowable(wordsOf);

/**
 * What went wrong, in a few words for a message, from the error or defect that caused it: the name and message of an
 * `Error`, then what it holds that its message does not say and its own fields (a tagged failure's `kind`, say) in
 * parentheses, or the formatted value of anything else. It never throws, whatever foreign code threw: an error that
 * holds what cannot be looked at gives its own words, and such a value itself what Effect's formatter says of it.
 */
export const causeProblem = (cause: unknown) => {
  return fullProblem(cause).pipe(
    Option.orElse(() => {
      return ownWords(cause);
    }),
    Option.getOrElse(() => {
      return cut(Formatter.format(cause));
    }),
  );
};
