import { Array, Boolean, type Option, pipe, Predicate, String } from 'effect';

import type { PackageManifest } from '#src/shared/model/package-manifest.ts';

/**
 * The start of a workspace glob that takes the folders it names out of those the other globs name.
 */
const NEGATION = '!';

/**
 * The workspace globs a manifest declares, in either form; none for a manifest that declares no workspaces.
 */
export const workspaceGlobs = ({ workspaces }: Pick<PackageManifest, 'workspaces'>): readonly string[] => {
  if (Predicate.isUndefined(workspaces)) {
    return [];
  }

  if (Predicate.hasProperty(workspaces, 'packages')) {
    return workspaces.packages;
  }

  return workspaces;
};

/**
 * The globs that find the workspace manifests, and the negated workspace globs, which are `!` rules of
 * `FileSystem.glob` that read nothing inside the folders they name.
 */
export interface ManifestGlobs {
  readonly exclude: readonly string[];
  readonly include: readonly string[];
}

/**
 * The manifest globs of a list of workspace globs: one `<glob>/package.json` per glob, and the negated globs that take
 * folders out.
 */
export const manifestGlobs = (globs: readonly string[]): ManifestGlobs => {
  const included = Array.filter(globs, Predicate.not(String.startsWith(NEGATION)));

  return {
    exclude: Array.filter(globs, String.startsWith(NEGATION)),
    include: Array.map(included, (glob) => {
      return `${glob}/package.json`;
    }),
  };
};

/**
 * The first glob that reaches outside the repository root, a `!` taken off: an absolute path (`/etc/*`, `C:/work/*`) or
 * one with a `..` segment.
 */
export const outsideGlob = (globs: readonly string[]): Option.Option<string> => {
  return Array.findFirst(globs, (glob) => {
    const pattern = pipe(glob, String.replace(/^!/u, ''));

    return Boolean.some([pipe(pattern, String.startsWith('/')), /^[A-Za-z]:/u.test(pattern), Array.contains(String.split(pattern, /[/\\]/u), '..')]);
  });
};
