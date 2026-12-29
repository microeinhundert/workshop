import { Array, Function, HashSet, Iterable, Match, Option, pipe, Predicate, String } from 'effect';

import { separatorsOf } from '#src/features/invocation/model/certain-shells.ts';
import { holdsLeftOver } from '#src/features/invocation/model/left-over-text.ts';
import type { Shell } from '#src/features/invocation/model/shell-state.ts';
import { partValue, startsWithTilde, type VariableLookup, wordValue } from '#src/features/invocation/model/word-value.ts';
import { expandsApart } from '#src/features/invocation/model/zsh-parameters.ts';
import type { Word, WordPart } from '#src/features/syntax/model/syntax-tree.ts';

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
 * What starts a pattern for file names.
 */
const PATTERN = /[*?[]/u;

/**
 * Whether an unquoted value holds a blank, which the shell splits it at, or a pattern, which it expands.
 */
const isSplitting = (value: string) => {
  return /\s/u.test(value) || PATTERN.test(value);
};

/**
 * Whether the shells read a home folder apart where a tilde of an argument names it: bash looks up the user's where
 * `HOME` is unset and leaves the word out where it is empty, and may take one with a pattern for the files it matches.
 */
const isUnlikeHome = (home: string) => {
  return String.isEmpty(home) || PATTERN.test(home);
};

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
 * Whether a part of a word is text the line wrote unquoted.
 */
const isLiteral = Predicate.isTagged('Literal');

/**
 * Whether a part of a word is an unquoted variable.
 */
const isParameter = Predicate.isTagged('Parameter');

/**
 * Whether a part of a word is one the shell splits: a variable, or text beside it, without quotes.
 */
export const isUnquoted = Predicate.or(isLiteral, isParameter);

/**
 * Whether a text holds one of some characters.
 */
const holdsAnyOf = (characters: string): Predicate.Predicate<string> => {
  const known = HashSet.fromIterable(characters);

  return (text) => {
    return Iterable.some(text, (character) => {
      return HashSet.has(known, character);
    });
  };
};

/**
 * Whether a word starts with the tilde of the home folder while `HOME` is one the shells do not read alike there.
 */
const startsInHome = (word: Word, lookup: VariableLookup, isUnlike: Predicate.Predicate<string>) => {
  return startsWithTilde(word) && Option.exists(lookup('HOME'), isUnlike);
};

/**
 * The text a part puts into its word unquoted, where the walk knows it: what the line wrote, behind the home folder
 * where it starts with the tilde of one, or a variable's value.
 */
const unquotedValue = (word: Word, part: WordPart, lookup: VariableLookup) => {
  if (!isUnquoted(part)) {
    return Option.none();
  }

  const value = partValue(part, lookup);

  const isFirst = Option.exists(Array.head(word.parts), (first) => {
    return first === part;
  });

  if (!isFirst || !startsWithTilde(word)) {
    return value;
  }

  return Option.zipWith(lookup('HOME'), value, String.concat);
};

/**
 * Whether a shell may split a part of a word, by what tells so of a text. Bash splits all that stands unquoted in a
 * word with an unquoted variable: the variable, what the line wrote beside it (`$X:main`) and the home folder.
 */
const splitsPart = (word: Word, lookup: VariableLookup, isSplit: Predicate.Predicate<string>): Predicate.Predicate<WordPart> => {
  if (!Array.some(word.parts, isParameter)) {
    return Function.constFalse;
  }

  return (part) => {
    return Option.exists(unquotedValue(word, part, lookup), isSplit);
  };
};

/**
 * Whether a part of a word may hold a character the line made a separator, at which bash splits it and zsh does not.
 * The separators are read once for a word, and no part of it where the line made none.
 */
export const splitsApart = (word: Word, lookup: VariableLookup, shell: Shell): Predicate.Predicate<WordPart> => {
  if (!Array.some(word.parts, isParameter)) {
    return Function.constFalse;
  }

  return Option.match(separatorsOf(shell, lookup), {
    onNone: () => {
      return splitsPart(word, lookup, Function.constTrue);
    },
    onSome: (separators) => {
      if (String.isEmpty(separators)) {
        return Function.constFalse;
      }

      return splitsPart(word, lookup, holdsAnyOf(separators));
    },
  });
};

/**
 * Whether a shell may split a word at an unquoted variable, or expand what stands beside it, to other words.
 */
const splits = (word: Word, lookup: VariableLookup, shell: Shell) => {
  return Array.some(word.parts, Predicate.or(splitsPart(word, lookup, isSplitting), splitsApart(word, lookup, shell)));
};

/**
 * Whether a word is unquoted variables alone, which the shell leaves out where they are empty.
 */
const isUnquotedVariable = ({ parts }: Word) => {
  return Array.every(parts, isParameter);
};

/**
 * What stands for a part of a word that leaves the text after it at the start of
 * a path: an empty one (`$X`, `""`), or one that ends in the colon between two.
 */
const OPENING = '\0';

/**
 * A tilde or an equals sign at the start of a path that only zsh sees there, since it
 * looks once the parts before are expanded: `$X~/a` and `$X=ls` with an empty `X`.
 */
const OPENED = /\0[~=]/u;

/**
 * The text of a part as far as it stands unquoted, else {@link OPENING} or {@link QUOTED} by its value.
 */
const openingPart = (part: WordPart, lookup: VariableLookup) => {
  if (isLiteral(part)) {
    return part.text;
  }

  if (Option.exists(partValue(part, lookup), Predicate.or(String.isEmpty, String.endsWith(':')))) {
    return OPENING;
  }

  return QUOTED;
};

/**
 * Whether zsh may read a tilde or an equals sign of a word behind an expansion, where bash leaves it as text.
 */
const opensApart = (word: Word, lookup: VariableLookup) => {
  if (!/[~=]/u.test(unquotedText(word))) {
    return false;
  }

  const texts = Array.map(word.parts, (part) => {
    return openingPart(part, lookup);
  });

  return OPENED.test(Array.join(texts, ''));
};

/**
 * Whether a word holds text whose expansion the walk does not know: one bash
 * and zsh read apart, or what the shell around the word's script expands.
 */
const expandsUnlike = (word: Word, lookup: VariableLookup) => {
  if (holdsLeftOver(word)) {
    return true;
  }

  return expandsApart(word.parts) || opensApart(word, lookup);
};

/**
 * The value of a word where the program gets it as one argument, the same in bash and in zsh; none where the walk
 * cannot know it, or where the shell may make other words, several or none of it.
 */
export const argumentValue = (word: Word, lookup: VariableLookup, shell: Shell) => {
  if (standsForOthers(unquotedText(word)) || splits(word, lookup, shell) || expandsUnlike(word, lookup) || startsInHome(word, lookup, isUnlikeHome)) {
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
  if (TILDE_OF_VALUE.test(unquotedText(word)) || expandsUnlike(word, lookup) || startsInHome(word, lookup, String.isEmpty)) {
    return Option.none();
  }

  return wordValue(word, lookup);
};

/**
 * Whether an argument of a declaration (`export NAME=value`) gives no value the walk knows, though its parts tell one:
 * its expansion is unlike (`expandsUnlike`), or the walk does not read its tilde.
 */
export const declaresUnlike = (word: Word, lookup: VariableLookup) => {
  if (expandsUnlike(word, lookup)) {
    return true;
  }

  const text = unquotedText(word);
  const unread = Option.exists(lookup('HOME'), String.isEmpty) ? /^~|:~/u : TILDE_OF_VALUE;

  return Option.exists(String.indexOf(text, '='), (index) => {
    return unread.test(pipe(text, String.slice(index + 1)));
  });
};
