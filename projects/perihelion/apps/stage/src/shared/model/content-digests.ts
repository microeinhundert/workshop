import { Array, Equal, HashMap, HashSet, pipe, String } from 'effect';

/**
 * The content digest of every file in a folder, by its path below the folder.
 */
export type ContentDigests = HashMap.HashMap<string, string>;

/**
 * The paths of the files a run's content holds.
 */
const pathsOf = (digests: ContentDigests) => {
  return HashSet.fromIterable(HashMap.keys(digests));
};

/**
 * The files of two runs' content that differ, sorted by path: those whose bytes changed and those only one run has.
 */
export const changedFiles = (first: ContentDigests, second: ContentDigests): readonly string[] => {
  return pipe(
    pathsOf(first),
    HashSet.union(pathsOf(second)),
    Array.fromIterable,
    Array.filter((file) => {
      return !Equal.equals(HashMap.get(first, file), HashMap.get(second, file));
    }),
    Array.sort(String.Order),
  );
};
