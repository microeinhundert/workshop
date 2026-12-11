import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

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
 * Placeholder names as a message names them: each as `{name}`, joined by commas.
 */
export const bracedPlaceholders = (names: readonly string[]) => {
  return Array.join(
    Array.map(names, (name) => {
      return `{${name}}`;
    }),
    ', ',
  );
};

/**
 * The text with each placeholder it holds replaced by its value, in one pass over the text, so a value is never read
 * for placeholders or replacement patterns itself; a placeholder without a value becomes nothing.
 */
export const filledPlaceholders = (text: string, values: PlaceholderValues) => {
  // Split by a pattern with one capturing group, the text alternates with the names it captures: a name at each odd
  // index.
  return pipe(
    text,
    String.split(PLACEHOLDER),
    Array.map((part, index) => {
      if (index % 2 === 0) {
        return part;
      }

      return Option.getOrElse(Record.get(values, part), Function.constant(''));
    }),
    Array.join(''),
  );
};
