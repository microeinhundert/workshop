import { flow, Formatter, Option, Predicate, String } from 'effect';

/**
 * An error in the language's own words, its name and its message; none for any other value, and none for an error whose
 * conversion to a text throws or gives no text. The test for an error is guarded with the conversion, since a revoked
 * proxy throws for it.
 */
const errorText = flow(
  Option.liftThrowable((cause: unknown) => {
    return Option.map(Option.liftPredicate(cause, Predicate.isError), (error) => {
      return error.toString();
    });
  }),
  Option.flatten,
  Option.filter(String.isString),
);

/**
 * What a thrown value says, for the message of the failure made of it, whatever foreign code threw: an error's name and
 * message, a text as it is, and any other value as Effect formats it for a message (`Formatter.format`). It never
 * throws, where the global `String` does on an object without a prototype, and tells what an object holds, where
 * `String` gives `[object Object]`. An error's `cause` is left out, as the error's own words leave it out.
 */
export const thrownText = (cause: unknown): string => {
  if (String.isString(cause)) {
    return cause;
  }

  return Option.getOrElse(errorText(cause), () => {
    return Formatter.format(cause);
  });
};
