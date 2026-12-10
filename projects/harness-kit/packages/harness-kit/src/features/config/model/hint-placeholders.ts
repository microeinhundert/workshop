import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

/**
 * The placeholders of an entry's `hint` that every Policy fills from the hook call: `{branch}`, the branch the
 * session's working copy is on; `{command}`, the command line of a Bash call; `{path}`, the file an editing tool
 * writes.
 */
export const CALL_PLACEHOLDERS: readonly string[] = ['branch', 'command', 'path'];

/**
 * The values of placeholders, by name without braces.
 */
export type PlaceholderValues = { readonly [Name in string]: string };

/**
 * A placeholder in a text: a name in braces.
 */
const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/gu;

/**
 * The names of the placeholders a text holds, in order, each once.
 */
export const placeholdersIn = (text: string) => {
  return pipe(
    text,
    String.matchAll(PLACEHOLDER),
    Array.fromIterable,
    Array.filterMap((match) => {
      const name = match[1];

      if (Predicate.isUndefined(name)) {
        return Result.failVoid;
      }

      return Result.succeed(name);
    }),
    Array.dedupe,
  );
};

/**
 * The placeholders a text holds that are none of the known ones, in order.
 */
export const unknownPlaceholders = (text: string, known: readonly string[]) => {
  return Array.difference(placeholdersIn(text), known);
};

/**
 * Whether a text holds a placeholder of the given name.
 */
export const mentionsPlaceholder = (text: string, name: string) => {
  return Array.contains(placeholdersIn(text), name);
};

/**
 * The text with each placeholder it holds replaced by its value; a placeholder without a value, such as `{path}` in a
 * Bash call, becomes nothing.
 */
export const filledPlaceholders = (text: string, values: PlaceholderValues) => {
  return Array.reduce(placeholdersIn(text), text, (filled, name) => {
    return pipe(filled, String.replaceAll(`{${name}}`, Option.getOrElse(Record.get(values, name), Function.constant(''))));
  });
};
