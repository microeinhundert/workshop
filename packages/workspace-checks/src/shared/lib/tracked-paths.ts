import { Array, Option, pipe, String } from 'effect';

/**
 * The modes git gives an entry that is not a regular file: a symbolic link, whose text is its target's, and a
 * submodule, which has no text.
 */
const UNREAD_MODES: readonly string[] = ['120000', '160000'];

/**
 * One entry of `git ls-files --stage -z`: `<mode> <object> <stage>\t<path>`.
 */
const STAGE_ENTRY = /^(?<mode>\d+) \S+ \d+\t(?<path>.+)$/su;

/**
 * The path of an entry of `git ls-files --stage -z` when the entry is a regular file.
 */
const regularFilePath = (entry: string): Option.Option<string> => {
  return pipe(
    entry,
    String.match(STAGE_ENTRY),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
    Option.filter((groups) => {
      return !Array.contains(UNREAD_MODES, groups.mode ?? '');
    }),
    Option.flatMapNullishOr((groups) => {
      return groups.path;
    }),
  );
};

/**
 * The paths of the regular files in the output of `git ls-files --stage -z`, in its order. Symbolic links are left out,
 * since their text is the file they point at, and so are submodules.
 */
export const trackedPaths = (output: string): readonly string[] => {
  return pipe(
    output,
    String.split('\u0000'),
    Array.flatMap((entry) => {
      return Option.toArray(regularFilePath(entry));
    }),
  );
};
