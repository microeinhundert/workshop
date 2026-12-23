import { matchesAnyGlob } from '@microeinhundert/effect-kit';
import { Array, pipe, Result, String } from 'effect';

/**
 * A lint override, as far as it is judged: the file patterns it names. Two packages hold the same one where it is the
 * same object, as one of a preset is.
 */
interface LintOverride {
  readonly files: readonly string[];
}

/**
 * A package that lints: its folder, the overrides its configuration holds, and the paths of its files from that folder.
 */
export interface LintedPackage {
  readonly folder: string;
  readonly overrides: readonly LintOverride[];
  readonly paths: readonly string[];
}

/**
 * A file pattern of a lint override that matches no file of the packages whose configuration holds the override.
 */
interface StalePattern {
  readonly folders: readonly string[];
  readonly pattern: string;
}

/**
 * Whether two overrides are one object.
 */
const isSame = (self: LintOverride, that: LintOverride) => {
  return self === that;
};

/**
 * A file pattern of Oxlint as a glob from the package's folder: a pattern without a slash matches in every folder, and
 * a leading `./` says nothing.
 */
const globOf = (pattern: string) => {
  if (!String.includes(pattern, '/')) {
    return `**/${pattern}`;
  }

  return String.replace(pattern, /^\.\//u, '');
};

/**
 * Whether a file pattern matches a file of one of the packages.
 */
const matchesFileOf = (packages: readonly LintedPackage[], pattern: string) => {
  const isMatch = matchesAnyGlob([globOf(pattern)]);

  return Array.some(packages, ({ paths }) => {
    return Array.some(paths, isMatch);
  });
};

/**
 * The packages whose configuration holds an override.
 */
const holdersOf = (packages: readonly LintedPackage[], override: LintOverride) => {
  return Array.filter(packages, ({ overrides }) => {
    return Array.some(overrides, (held) => {
      return isSame(held, override);
    });
  });
};

/**
 * The file patterns of the packages' lint overrides that match no file, each override once: one that several packages
 * hold is judged by the files of them all, since a shared pattern need not fit every package.
 */
export const stalePatterns = (packages: readonly LintedPackage[]): readonly StalePattern[] => {
  const overrides = pipe(
    packages,
    Array.flatMap((linted) => {
      return linted.overrides;
    }),
    Array.dedupeWith(isSame),
  );

  return Array.flatMap(overrides, (override) => {
    const holders = holdersOf(packages, override);

    const folders = Array.map(holders, ({ folder }) => {
      return folder;
    });

    return Array.filterMap(override.files, (pattern) => {
      if (matchesFileOf(holders, pattern)) {
        return Result.failVoid;
      }

      return Result.succeed({
        folders,
        pattern,
      });
    });
  });
};
