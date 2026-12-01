import { Function, Option, pipe, String } from 'effect';

/**
 * The project of an issue key: the text before its last dash (`T` of `T-12`), the key itself without one.
 */
export const issueKeyProject = (key: string) => {
  return pipe(
    key,
    String.lastIndexOf('-'),
    Option.match({
      onNone: Function.constant(key),
      onSome: (dash) => {
        return pipe(key, String.slice(0, dash));
      },
    }),
  );
};
