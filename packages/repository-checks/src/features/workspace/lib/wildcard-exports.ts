import type { PackageManifest } from '@microeinhundert/workspaces';
import { Array, pipe, Predicate, Record, String } from 'effect';

/**
 * A manifest's `exports` and every value nested in it: a target, `null` that excludes a subpath, a list of fallbacks,
 * or an object of subpaths or conditions.
 */
type ExportsTree = Exclude<PackageManifest['exports'], undefined>;

/**
 * Whether a subpath or a target holds a wildcard, which maps every file of a folder out of the package.
 */
const isWildcard = (path: string): boolean => {
  return pipe(path, String.includes('*'));
};

/**
 * The subpaths and targets with a wildcard in one value of `exports`, keys before the values they hold.
 */
const wildcardsIn = (value: ExportsTree): readonly string[] => {
  if (Predicate.isString(value)) {
    return Array.filter([value], isWildcard);
  }

  if (Predicate.isNull(value)) {
    return [];
  }

  if (Array.isArray<ExportsTree>(value)) {
    return Array.flatMap(value, wildcardsIn);
  }

  return Array.flatMap(Record.toEntries(value), ([key, nested]) => {
    return [...Array.filter([key], isWildcard), ...wildcardsIn(nested)];
  });
};

/**
 * Every subpath and every target of a manifest's `exports` that holds a wildcard, in the order the manifest lists them;
 * none when it has no `exports`.
 */
export const wildcardExports = (exports: PackageManifest['exports']): readonly string[] => {
  if (Predicate.isUndefined(exports)) {
    return [];
  }

  return wildcardsIn(exports);
};
