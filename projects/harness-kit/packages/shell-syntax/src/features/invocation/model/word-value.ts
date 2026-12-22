import { Array, Function, Match, Option, pipe, Predicate, String } from 'effect';

import type { DoubleQuotedPart, Parameter, Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * What a variable holds, or nothing when the walk cannot tell.
 */
export type VariableLookup = (name: string) => Option.Option<string>;

/**
 * The tilde a word starts with, unquoted, which expands to the home folder: `~` alone or before a `/`.
 */
const LEADING_TILDE = /^~(?=\/|$)/u;

/**
 * The last segment of a path, which names the program: `bash` for `/bin/bash`.
 */
export const programName = (path: string) => {
  return pipe(
    path,
    String.lastIndexOf('/'),
    Option.match({
      onNone: Function.constant(path),
      onSome: (index) => {
        return pipe(path, String.slice(index + 1));
      },
    }),
  );
};

/**
 * The texts of some parts joined, or nothing when any of them is unknown.
 */
const joinedValues = (values: readonly Option.Option<string>[]) => {
  return Option.map(Option.all(values), Array.join(''));
};

/**
 * Whether a parameter expansion gives its variable's value as it is: `$name` or `${name}`, not a length (`${#name}`),
 * an indirection (`${!name}`) or an operator after the name.
 */
const isPlainParameter = ({ name, text }: Parameter) => {
  return Array.contains([String.concat('$', name), pipe('${', String.concat(name), String.concat('}'))], text);
};

/**
 * The text a part expands to, or nothing when it depends on something the walk cannot know or is no one text: a
 * substitution, an arithmetic expansion, an array value, a parameter expansion other than `$name` or `${name}`
 * (`${d/a/b}`, `${#d}`, `${!d}`) or a variable `lookup` does not know.
 */
export const partValue = (part: DoubleQuotedPart | WordPart, lookup: VariableLookup): Option.Option<string> => {
  return Match.value(part).pipe(
    Match.tag('AnsiCQuoted', 'Escaped', 'Literal', 'SingleQuoted', ({ text }) => {
      return Option.some(text);
    }),
    Match.tag('Parameter', (parameter) => {
      return Option.flatMap(Option.liftPredicate(parameter.name, Function.constant(isPlainParameter(parameter))), lookup);
    }),
    Match.tag('DoubleQuoted', ({ parts }) => {
      return joinedValues(
        Array.map(parts, (inner) => {
          return partValue(inner, lookup);
        }),
      );
    }),
    Match.tag('Arithmetic', 'ArrayValue', 'CommandSubstitution', 'ProcessSubstitution', Function.constant(Option.none())),
    Match.exhaustive,
  );
};

/**
 * The text some parts expand to together, or nothing when any of them is unknown.
 */
const partsValue = (parts: readonly WordPart[], lookup: VariableLookup) => {
  return joinedValues(
    Array.map(parts, (part) => {
      return partValue(part, lookup);
    }),
  );
};

/**
 * Whether a word starts with an unquoted tilde that expands to the home folder.
 */
export const startsWithTilde = (word: Word) => {
  return Option.exists(Array.head(word.parts), (first) => {
    return Predicate.isTagged(first, 'Literal') && LEADING_TILDE.test(first.text);
  });
};

/**
 * The text a word expands to, with a leading unquoted `~` and the variables `lookup` knows expanded, or nothing when it
 * holds a substitution or a variable the walk cannot know.
 */
export const wordValue = (word: Word, lookup: VariableLookup) => {
  const value = partsValue(word.parts, lookup);

  if (!startsWithTilde(word)) {
    return value;
  }

  return Option.zipWith(lookup('HOME'), value, (home, expanded) => {
    return String.concat(home, pipe(expanded, String.slice(1)));
  });
};
