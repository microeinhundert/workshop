import { Array, Function, Option, pipe, RegExp, String } from 'effect';

import { hasLetter, NAME_END, namesOfPerson, namesPattern } from '#src/features/reports/lib/clean-names.ts';
import { ESCAPE_END, looselyWritten, SLASH } from '#src/features/reports/lib/loose-text.ts';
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
const IPV4 = new RegExp.RegExp(String.String.raw`(?:(?<![\w.])|${ESCAPE_END})(?!127\.|0\.0\.0\.0)\d{1,3}(?:\.\d{1,3}){3}(?!\w|\.\d)`, 'giu');

/**
 * The address of a machine in groups of hexadecimal digits, all eight or with a gap, but for those of every machine for
 * itself. A time of day and a place in a file have fewer groups and no gap. A word and a colon may stand before it.
 */
const IPV6 = new RegExp.RegExp(String.String.raw`(?:(?<![\w.:])|(?<=[g-z_][\w-]*:)|${ESCAPE_END})(?!::1?(?![\w:]))(?:(?:[\da-f]{1,4}:){7}[\da-f]{1,4}|(?=[\d:a-f]*::)[\da-f]{0,4}(?::[\da-f]{0,4}){2,7})(?![\w:[])`, 'giu');

/**
 * The name of a folder in a path that may be encoded: up to the next slash, or what ends a path in a text.
 */
const FOLDER = String.String.raw`(?:(?!${SLASH})[^\s"'(),:;<>|\\])+`;

/**
 * The home folder of anyone, but for the one all people of a Mac
 * share, and not where the path of a page on the web begins with it.
 */
const HOME = new RegExp.RegExp(String.String.raw`${SLASH}(?<!https?:\/\/[^\s"'\/]+\/)(?:Users(?!${SLASH}Shared${NAME_END})|home)${SLASH}${FOLDER}`, 'giu');

/**
 * A disk, whose name often holds its owner's, and spaces. The folder of the system's own disks is another.
 */
const VOLUME = new RegExp.RegExp(String.String.raw`(?<!${SLASH}System)${SLASH}Volumes${SLASH}(?:(?!${SLASH})[^\n":<>\\])+`, 'giu');

/**
 * The temporary folder of a person, whose name is made from their account.
 */
const TEMPORARY = new RegExp.RegExp(String.String.raw`(?:${SLASH}private)?${SLASH}var${SLASH}folders${SLASH}${FOLDER}${SLASH}${FOLDER}`, 'giu');

/**
 * Replaces the home folder with a sign, where it is not the beginning of a longer name, whatever its case, as the Mac's
 * file system takes a path. A character with an accent is one or two in Unicode, so it is looked for in both forms.
 */
const homeReplaced = (home: string): Clean => {
  if (String.isEmpty(home)) {
    return Function.identity;
  }

  const forms = pipe(
    [String.normalize('NFC'), String.normalize('NFD')],
    Array.map((normalized) => {
      return looselyWritten(normalized(home));
    }),
    Array.join('|'),
  );

  return String.replaceAll(new RegExp.RegExp(`(?:${forms})${NAME_END}`, 'giu'), '~');
};

/**
 * Replaces every one of the names with a sign.
 */
const namesReplaced = (names: readonly string[], sign: string): Clean => {
  return Option.match(namesPattern(names), {
    onNone: Function.constant(Function.identity),
    onSome: (pattern) => {
      return String.replaceAll(new RegExp.RegExp(pattern, 'giu'), sign);
    },
  });
};

/**
 * Makes what takes out of a text whatever says who a person is: home folders, disks
 * and the temporary folder in any path, the names of the person and of the machine,
 * the addresses of machines, and of an address what comes with it and may be secret.
 */
export const textCleaner = ({ computer, home, machine, person, user }: PrivateNames): Clean => {
  // A machine called by its address has a number there.
  const labels = pipe(String.split(machine, '.'), Array.take(1), Array.filter(hasLetter));

  return Function.flow(
    String.replaceAll(ADDRESS, '$1$2'),
    // Before the names of the person, which they hold.
    homeReplaced(home),
    String.replaceAll(HOME, '~'),
    String.replaceAll(VOLUME, '[volume]'),
    String.replaceAll(TEMPORARY, '[temporary]'),
    // Before the names, one of which may be a number.
    String.replaceAll(IPV4, '[address]'),
    String.replaceAll(IPV6, '[address]'),
    // Before the names of the person, one of which that of the machine often holds.
    namesReplaced([machine, ...labels, computer], '[machine]'),
    namesReplaced([user, ...namesOfPerson(person)], '[user]'),
  );
};
