import { Formatter, Option, pipe, String } from 'effect';

import { thrownError } from '#src/shared/lib/thrown-error.ts';

/**
 * An error in the language's own words, its name and its message; none for one whose conversion to a text throws.
 */
const errorText = Option.liftThrowable((error: Error) => {
  return error.toString();
});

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

  return pipe(
    thrownError(cause),
    Option.flatMap(errorText),
    // An error may give any value for its text.
    Option.filter(String.isString),
    Option.getOrElse(() => {
      return Formatter.format(cause);
    }),
  );
};
