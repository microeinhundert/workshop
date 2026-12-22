import { Array, Cause, Formatter, Option, pipe, Predicate, Record, Result, Schema, SchemaIssue, String } from 'effect';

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
 * A thrown value in its own words: an error's name and message, or the formatted value of anything else.
 */
const wordsOf = (cause: unknown) => {
  if (Predicate.isError(cause)) {
    return `${cause.name}: ${cause.message}`;
  }

  return Formatter.format(cause);
};

/**
 * The defects an error holds in an Effect `Cause`, each as `cause=<its words>`: a Schema's call without an Effect
 * throws an error that names only itself where a check or the engine threw inside it ("Constructor adapter can only
 * throw schema issues"), and the `Cause` alone says what. All of them, since Effect makes a defect of a failure it puts
 * before one; but no issue of a Schema, which would write out the Schema and the value it refused. Any other cause is
 * left out, since a failure's own message speaks for it.
 */
const heldDefects = ({ cause }: Error) => {
  if (!Cause.isCause(cause)) {
    return [];
  }

  return Array.filterMap(cause.reasons, (reason) => {
    if (!Cause.isDieReason(reason) || SchemaIssue.isIssue(reason.defect)) {
      return Result.failVoid;
    }

    return Result.succeed(`cause=${wordsOf(reason.defect)}`);
  });
};

/**
 * What went wrong, in a few words for a message, from the error or defect that caused it: the name and message of an
 * `Error`, then the defects a `Cause` in it holds and its own fields (a tagged failure's `kind`, say) in parentheses,
 * or the formatted value of anything else.
 */
export const causeProblem = (cause: unknown) => {
  const named = wordsOf(cause);

  if (!Predicate.isError(cause)) {
    return named;
  }

  const fields = [...heldDefects(cause), ...ownFields(cause)];

  if (Array.isReadonlyArrayEmpty(fields)) {
    return named;
  }

  return pipe(named, String.concat(` (${Array.join(fields, ', ')})`));
};
