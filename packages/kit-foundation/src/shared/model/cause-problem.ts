import { Array, Cause, Formatter, Option, pipe, Predicate, Record, Result, Schema, String } from 'effect';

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
 * The error an error holds in an Effect `Cause`, as `cause=<name>: <message>`: a Schema's call without an Effect throws
 * one that names only itself where a check or the engine threw inside it ("Constructor adapter can only throw schema
 * issues"), and the `Cause` alone says what. Any other cause is left out, since a failure's own message speaks for it.
 */
const heldDefect = ({ cause }: Error) => {
  return pipe(
    Option.liftPredicate(cause, Cause.isCause),
    Option.flatMap((held) => {
      return Result.getSuccess(Cause.findDefect(held));
    }),
    Option.filter(Predicate.isError),
    Option.map(({ message, name }) => {
      return `cause=${name}: ${message}`;
    }),
    Option.toArray,
  );
};

/**
 * What went wrong, in a few words for a message, from the error or defect that caused it: the name and message of an
 * `Error`, then the defect a `Cause` in it holds and its own fields (a tagged failure's `kind`, say) in parentheses,
 * or the formatted value of anything else.
 */
export const causeProblem = (cause: unknown) => {
  if (!Predicate.isError(cause)) {
    return Formatter.format(cause);
  }

  const named = `${cause.name}: ${cause.message}`;
  const fields = [...heldDefect(cause), ...ownFields(cause)];

  if (Array.isReadonlyArrayEmpty(fields)) {
    return named;
  }

  return pipe(named, String.concat(` (${Array.join(fields, ', ')})`));
};
