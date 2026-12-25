import { Array, pipe, String } from 'effect';

/**
 * A backslash that is no part of the name: it stands before a space or a `#`, which `make` would read otherwise.
 */
const ESCAPED = /\\(?=[ #])/gu;

/**
 * The white space between two names: any but the space a backslash makes part of a name.
 */
const BETWEEN_NAMES = /(?<!\\)\s+/u;

/**
 * What ends the object file, which the files after it are the dependencies of.
 */
const TARGET_END = ':';

/**
 * A name as a dependency file writes it, for `make` to read: a space and a `#` behind a backslash, a `$` twice.
 */
const writtenName = (name: string) => {
  // In what takes the place of a match, `$&` is the match and `$$` one `$`.
  return pipe(name, String.replaceAll(/[ #]/gu, '\\$&'), String.replaceAll('$', '$$$$'));
};

/**
 * A name as it is on the disk, read as a dependency file writes it ({@link writtenName}).
 */
const readName = (written: string) => {
  return pipe(written, String.replaceAll(ESCAPED, ''), String.replaceAll('$$', '$$'));
};

/**
 * The files below a folder that a dependency file names, as the compiler writes one for `make` (`-MD`): the source it
 * compiled and every file it included, directly or through another, those of its precompiled header among them. The
 * object file is left out. A line that does not hold the folder is passed over unread, since nearly all of a file's two
 * thousand lines name the engine's headers.
 */
export const includedFiles = (text: string, folder: string) => {
  const start = `${writtenName(folder)}/`;

  /**
   * Whether a name of the file is that of a file below the folder, and not the object file.
   */
  const isIncluded = (name: string) => {
    return String.startsWith(name, start) && !String.endsWith(name, TARGET_END);
  };

  return pipe(
    String.split(text, '\n'),
    Array.filter(String.includes(start)),
    Array.flatMap((line) => {
      return Array.filter(String.split(line, BETWEEN_NAMES), isIncluded);
    }),
    Array.map(readName),
  );
};
