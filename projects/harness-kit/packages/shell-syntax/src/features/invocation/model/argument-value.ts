import { Array, Function, Match, Option, pipe, Predicate, Schema, String } from 'effect';

import { partValue, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import { Parameter, type Word, type WordPart } from '#src/features/syntax/model/syntax-tree.ts';

/**
 * What stands for the parts of a word that are no unquoted text, whose characters expand nothing.
 */
const QUOTED = '_';

/**
 * What makes a shell put other words in place of an unquoted one, brackets and braces aside: a character of a pattern
 * for file names; the start of a folder or a program it names by means of its own (`~user`, `~+`, zsh's `=ls`); and the
 * tilde of `NAME=~…`, which bash expands in an argument too, and zsh does not.
 */
const EXPANDING = /[*?]|^~[^/]|^=[A-Za-z_]|^[A-Za-z_]\w*=(?:~|.*:~)/u;

/**
 * A tilde of an assigned value that names another folder than the home folder at its start: `~user`, `~/a:~/b`.
 */
const TILDE_OF_VALUE = /^~[^/]|:~/u;

/**
 * What an unquoted expansion splits at, or expands as a pattern.
 */
const SPLITTING = /[\s*?[]/u;

/**
 * The text of a part as far as it stands unquoted, else {@link QUOTED}.
 */
const unquotedPart = (part: WordPart) => {
  return Match.value(part).pipe(
    Match.tag('Literal', ({ text }) => {
      return text;
    }),
    Match.tag('AnsiCQuoted', 'Arithmetic', 'ArrayValue', 'CommandSubstitution', 'DoubleQuoted', 'Escaped', 'Parameter', 'ProcessSubstitution', 'SingleQuoted', Function.constant(QUOTED)),
    Match.exhaustive,
  );
};

/**
 * The text of a word as far as it stands unquoted, each other part of it as {@link QUOTED}.
 */
const unquotedText = ({ parts }: Word) => {
  return pipe(parts, Array.map(unquotedPart), Array.join(''));
};

/**
 * The text between the first of an opening character and the last of its closing one; none without both.
 */
const enclosed = (text: string, opening: string, closing: string) => {
  return pipe(
    Option.all([String.indexOf(text, opening), String.lastIndexOf(text, closing)]),
    Option.filter(([start, end]) => {
      return start < end;
    }),
    Option.map(([start, end]) => {
      return pipe(text, String.slice(start + 1, end));
    }),
  );
};

/**
 * Whether a text holds a pattern in brackets (`[ab]`), which the `[` of a test, alone, is not.
 */
const holdsBrackets: Predicate.Predicate<string> = (text) => {
  return Option.exists(enclosed(text, '[', ']'), String.isNonEmpty);
};

/**
 * Whether a text holds braces that make several words (`{a,b}`, `{1..3}`), which `{}` and `stash@{0}` are not.
 */
const holdsBraces: Predicate.Predicate<string> = (text) => {
  return Option.exists(enclosed(text, '{', '}'), (inner) => {
    return String.includes(inner, ',') || String.includes(inner, '..');
  });
};

/**
 * Whether the shell may put other words in place of an unquoted text: the files a pattern matches, the words of braces,
 * or a folder or program it names by means of its own (`~user`). It looks for the characters and does not read the
 * pattern, so it may answer yes for a text that stays as it is, never the reverse.
 */
const standsForOthers = pipe(
  holdsBrackets,
  Predicate.or(holdsBraces),
  Predicate.or((text) => {
    return EXPANDING.test(text);
  }),
);

/**
 * Whether a part of a word is an unquoted variable.
 */
const isParameter = Schema.is(Parameter);

/**
 * Whether an unquoted variable of a word holds a value the shell may split or expand to other words.
 */
const splits = ({ parts }: Word, lookup: VariableLookup) => {
  return Array.some(Array.filter(parts, isParameter), (parameter) => {
    return Option.exists(partValue(parameter, lookup), (value) => {
      return SPLITTING.test(value);
    });
  });
};

/**
 * Whether a word is unquoted variables alone, which the shell leaves out where they are empty.
 */
const isUnquotedVariable = ({ parts }: Word) => {
  return Array.every(parts, isParameter);
};

/**
 * The value of a word where the program gets it as one argument, the same in bash and in zsh; none where the walk
 * cannot know it, or where the shell may make other words, several or none of it.
 */
export const argumentValue = (word: Word, lookup: VariableLookup) => {
  if (standsForOthers(unquotedText(word)) || splits(word, lookup)) {
    return Option.none();
  }

  return Option.filter(wordValue(word, lookup), (value) => {
    return String.isNonEmpty(value) || !isUnquotedVariable(word);
  });
};

/**
 * The value an assignment (`NAME=value`) gives its variable, which no shell splits or takes as a pattern; none where
 * the walk cannot know it, or where a tilde names a folder other than the home folder.
 */
export const assignedValue = (word: Word, lookup: VariableLookup) => {
  return Option.filter(wordValue(word, lookup), () => {
    return !TILDE_OF_VALUE.test(unquotedText(word));
  });
};

/**
 * Whether an argument of a declaration (`export NAME=value`) assigns a value whose tilde the walk does not read.
 */
export const declaresTilde = (word: Word) => {
  const text = unquotedText(word);

  return Option.exists(String.indexOf(text, '='), (index) => {
    return TILDE_OF_VALUE.test(pipe(text, String.slice(index + 1)));
  });
};
