import { Array, Option, pipe, String } from 'effect';

import { resolvedPath } from '#src/shared/model/resolved-path.ts';

/**
 * A path a word of a command names: the path, absolute and normalised,
 * and what the word holds before it (`--out=` of `--out=/repo/dist`).
 */
interface NamedPath {
  readonly path: string;
  readonly prefix: string;
}

/**
 * What a word holds in front of a value: an option's `--name=` or `-n=`, a short option's letter with its value
 * attached (`-I`), or a `NAME=` of an assignment a program reads (`make DESTDIR=…`).
 */
const VALUE_PREFIX = /^(-[^=]*=|-[A-Za-z]|[A-Za-z_][A-Za-z0-9_]*=)(.*)$/su;

/**
 * Whitespace, which a path rarely holds and the text of a message (`-m "…"`) usually does.
 */
const WHITESPACE = /\s/u;

/**
 * A word split into what it holds in front of a value
 * ({@link VALUE_PREFIX}) and the value; an empty prefix for any other word.
 */
const optionSplit = (word: string) => {
  const split = pipe(
    word,
    String.match(VALUE_PREFIX),
    Option.flatMap((groups) => {
      return Option.all([Array.get(groups, 1), Array.get(groups, 2)]);
    }),
  );

  return Option.match(split, {
    onNone: () => {
      return {
        prefix: '',
        value: word,
      };
    },
    onSome: ([prefix, value]) => {
      return {
        prefix,
        value,
      };
    },
  });
};

/**
 * The path the value of a word names, behind what it holds in front ({@link VALUE_PREFIX}):
 * an absolute path, or a relative one that climbs with `..` against the folder the command
 * runs in, the only relative paths that can leave it; none for any other word, a word with
 * whitespace, which is text rather than a path, and a climbing path whose folder is unknown.
 */
export const namedPath = (word: string, folder: Option.Option<string>): Option.Option<NamedPath> => {
  const { prefix, value } = optionSplit(word);

  if (WHITESPACE.test(word)) {
    return Option.none();
  }

  if (pipe(value, String.startsWith('/'))) {
    return Option.some({
      path: resolvedPath('/', value),
      prefix,
    });
  }

  if (!Array.contains(String.split(value, '/'), '..')) {
    return Option.none();
  }

  return Option.map(folder, (known) => {
    return {
      path: resolvedPath(known, value),
      prefix,
    };
  });
};
