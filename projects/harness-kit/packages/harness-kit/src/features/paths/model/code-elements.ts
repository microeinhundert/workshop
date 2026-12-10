import { Array, type Predicate } from 'effect';

import { Element } from '#src/features/paths/model/code-program.ts';

/**
 * Any number of folders, each ending in its slash, which may be none.
 */
export const FOLDERS: Element = Element.Folders();

/**
 * Any run of characters of a file name, which may be empty.
 */
export const RUN: Element = Element.Run();

/**
 * A character that a test accepts, and that no name character before it makes a member of a longer name when
 * `notAfterName`.
 */
export const testElement = (test: Predicate.Predicate<string>, notAfterName = false): Element => {
  return Element.Character({
    literal: '',
    notAfterName,
    test,
  });
};

/**
 * The element that reads one character, itself.
 */
const characterElement = (character: string, notAfterName: boolean): Element => {
  return Element.Character({
    literal: character,
    notAfterName,
    test: (read) => {
      return read === character;
    },
  });
};

/**
 * The elements of a literal text: a character each, the first of which needs no name character before it when the
 * literal starts a name.
 */
export const literalElements = (text: string, startsName: boolean): readonly Element[] => {
  return Array.map(Array.fromIterable(text), (character, index) => {
    return characterElement(character, startsName && index === 0);
  });
};
