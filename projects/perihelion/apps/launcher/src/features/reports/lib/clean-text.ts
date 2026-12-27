import { Array, Function, pipe, RegExp, String } from 'effect';
import { Hex } from 'effect/encoding';

import type { PrivateNames } from '#src/features/reports/model/private-names.ts';

/**
 * Something that is replaced wherever it stands in a text.
 */
type Clean = (text: string) => string;

/**
 * An address up to its query or fragment, which may hold a token, and the name and password before its host.
 */
const ADDRESS = /([a-z][\d+.a-z-]*:\/\/)(?:[^\s"'/<>@]*@)?([^\s"'#<>?]*)(?:[#?][^\s"'<>)]*)?/giu;

/**
 * The address of a machine in four numbers, but for those of every machine for itself.
 */
const IPV4 = /(?<![\w.])(?!127\.|0\.0\.0\.0)\d{1,3}(?:\.\d{1,3}){3}(?!\w|\.\d)/gu;

/**
 * The address of a machine in groups of hexadecimal digits, all eight or with a gap, but for those of every machine for
 * itself. A time of day and a place in a file have fewer groups and no gap.
 */
const IPV6 = /(?<![\w.:])(?!::1?(?![\w:]))(?:(?:[\da-f]{1,4}:){7}[\da-f]{1,4}|(?=[\d:a-f]*::)[\da-f]{0,4}(?::[\da-f]{0,4}){2,7})(?![\w:[])/giu;

/**
 * The names a machine has where it has none of its own.
 */
const NAMELESS: readonly string[] = ['', 'localhost'];

/**
 * Writes the bytes of a text as an address does.
 */
const percentEncoded = (text: string) => {
  return String.replaceAll(Hex.encode(text), /../gu, '%$&');
};

/**
 * The pattern of one character, as it is or as an address encodes it.
 */
const characterPattern = (character: string) => {
  return `(?:${RegExp.escape(character)}|${percentEncoded(character)})`;
};

/**
 * The pattern of a text in any mixture of the two, whatever its case, as the Mac's file system takes a path.
 */
const looselyWritten = (text: string) => {
  return pipe(Array.fromIterable(text), Array.map(characterPattern), Array.join(''));
};

/**
 * The end of a name, where no letter or digit goes on.
 */
const NAME_END = String.String.raw`(?![\p{L}\p{M}\p{N}])`;

/**
 * The beginning of a name: no letter or digit before it, but for the last ones of a character an address encodes.
 */
const NAME_START = String.String.raw`(?:(?<![\p{L}\p{N}])|(?<=%[\da-f]{2}))`;

/**
 * Replaces a text with a sign, where it is not the beginning of a longer name, and only after what `start` asks for. A
 * character with an accent is one or two in Unicode, so it is looked for in both forms. A text without a character is
 * nothing to look for.
 */
const replaced = (text: string, sign: string, start = ''): Clean => {
  if (Array.contains(NAMELESS, text)) {
    return Function.identity;
  }

  const forms = pipe(
    [String.normalize('NFC'), String.normalize('NFD')],
    Array.map((normalized) => {
      return looselyWritten(normalized(text));
    }),
    Array.join('|'),
  );

  return String.replaceAll(new RegExp.RegExp(`${start}(?:${forms})${NAME_END}`, 'giu'), sign);
};

/**
 * Replaces a name with a sign where it stands by itself.
 */
const nameReplaced = (name: string, sign: string) => {
  return replaced(name, sign, NAME_START);
};

/**
 * Makes what takes out of a text whatever says who a person is: the home folder in any path, the name of the person
 * and of the machine, the addresses of machines, and of an address what comes with it and may be secret.
 */
export const textCleaner = ({ home, machine, user }: PrivateNames): Clean => {
  const label = pipe(String.split(machine, '.'), Array.headNonEmpty);

  return Function.flow(
    String.replaceAll(ADDRESS, '$1$2'),
    // Before the name of the person, which it holds.
    replaced(home, '~'),
    nameReplaced(machine, '[machine]'),
    nameReplaced(label, '[machine]'),
    nameReplaced(user, '[user]'),
    String.replaceAll(IPV4, '[address]'),
    String.replaceAll(IPV6, '[address]'),
  );
};
