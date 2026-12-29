import { Array, Glob, pipe, String } from 'effect';

/**
 * How a glob starts that names a file in any folder.
 */
const ANY_FOLDER = '**/';

/**
 * The folders a file lies in, from the one its path starts at down to its own, each as what a name in it starts with.
 */
const foldersOf = (file: string) => {
  const names = pipe(file, String.split('/'), Array.dropRight(1));

  return Array.scan(names, '', (folder, name) => {
    return `${folder}${name}/`;
  });
};

/**
 * The files that globs name outright, which can be looked up on the disk without listing a folder, so
 * whether git ignores them or not: the path of a glob without a wildcard, and for one with none but a
 * leading `**` its name in each folder a linted file lies in, which is where a tool looks for its
 * configuration. Not all of them need exist. A glob with any other wildcard, braces or an escape names none.
 */
export const namedFiles = (globs: readonly string[], linted: readonly string[]) => {
  const folders = Array.dedupe(Array.flatMap(linted, foldersOf));

  return Array.flatMap(globs, (glob) => {
    const isAnywhere = pipe(glob, String.startsWith(ANY_FOLDER));
    const name = isAnywhere ? pipe(glob, String.slice(ANY_FOLDER.length)) : glob;

    if (Glob.escape(name) !== name) {
      return [];
    }

    if (!isAnywhere) {
      return [name];
    }

    return Array.map(folders, String.concat(name));
  });
};
