import { Array, pipe, Result, String } from 'effect';

/**
 * The entries of a list file, such as a user's allow file or a command table's list: one per line, without what
 * follows a `#` and without blank lines.
 */
export const listLines = (text: string) => {
  return pipe(
    text,
    String.split('\n'),
    Array.filterMap((line) => {
      const entry = pipe(line, String.split('#'), Array.headNonEmpty, String.trim);

      if (String.isEmpty(entry)) {
        return Result.failVoid;
      }

      return Result.succeed(entry);
    }),
  );
};
