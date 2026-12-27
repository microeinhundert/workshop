import { Array } from 'effect';

/**
 * The arguments of a `lint:fix` command line that are the name of no linted package: a folder name (`oxlint-config`),
 * a path or a misspelled package name, which would select no package and so fix nothing.
 */
export const unknownPackages = (args: readonly string[], packageNames: readonly string[]): readonly string[] => {
  return Array.difference(args, packageNames);
};
