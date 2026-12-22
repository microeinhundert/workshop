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
 * An error's own fields beyond those its name and message say, each as `name=value`; a text field its message already
 * holds (an adapter's call names its adapter and operation) is left out.
 */
const ownFields = (error: Error) => {
  return pipe(
    decodeFields(error),
    Option.getOrElse(Record.empty<string, unknown>),
    Record.filter((value, key) => {
      if (Array.contains(NAMED_PROPERTIES, key)) {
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

  return Formatter.format(cause);
};

/**
 * What an error holds that its message does not say: the issue a Schema's `make` throws an error for ("Schema
 * validation failed"), or the defects of an Effect `Cause`, which a Schema's call without an Effect puts into an error
 * that names only itself where a check or the engine threw inside it ("Constructor adapter can only throw schema
 * issues"). All of them, since Effect makes a defect of a failure it puts before one. Any other cause is left out,
 * since a failure's own message speaks for it.
 */
const heldCauses = ({ cause }: Error): readonly unknown[] => {
  if (SchemaIssue.isIssue(cause)) {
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
 * What an error holds ({@link heldCauses}), each as `cause=<its words>`.
 */
const causeFields = (error: Error) => {
  return Array.map(heldCauses(error), (held) => {
    return `cause=${wordsOf(held)}`;
  });
};

/**
 * What went wrong, in a few words for a message, from the error or defect that caused it: the name and message of an
 * `Error`, then what it holds that its message does not say and its own fields (a tagged failure's `kind`, say) in
 * parentheses, or the formatted value of anything else.
 */
export const causeProblem = (cause: unknown) => {
  const named = wordsOf(cause);

  if (!Predicate.isError(cause)) {
    return named;
  }

  const fields = [...causeFields(cause), ...ownFields(cause)];

  if (Array.isReadonlyArrayEmpty(fields)) {
    return named;
  }

  return pipe(named, String.concat(` (${Array.join(fields, ', ')})`));
};
