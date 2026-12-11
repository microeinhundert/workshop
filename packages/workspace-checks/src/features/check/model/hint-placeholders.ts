import { Array, Function, Option, pipe, Predicate, Record, Result, String } from 'effect';

/**
 * The placeholders an entry's `hint` may name, each filled from the Violation whose fix it replaces: `{config}`, the
 * configuration file the run loaded, relative to the repository root; `{entry}`, the entry's id; `{fix}`, the Check's
 * own fix; `{subject}`, the Violation's subject.
 */
export const HINT_PLACEHOLDERS: readonly string[] = ['config', 'entry', 'fix', 'subject'];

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
const placeholdersIn = (text: string) => {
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
 * The placeholders a text holds that are none of {@link HINT_PLACEHOLDERS}, in order.
 */
export const unknownPlaceholders = (text: string) => {
  return Array.difference(placeholdersIn(text), HINT_PLACEHOLDERS);
};

/**
 * The text with each placeholder it holds replaced by its value; a placeholder without a value becomes nothing.
 */
export const filledPlaceholders = (text: string, values: PlaceholderValues) => {
  return Array.reduce(placeholdersIn(text), text, (filled, name) => {
    return pipe(filled, String.replaceAll(`{${name}}`, Option.getOrElse(Record.get(values, name), Function.constant(''))));
  });
};
