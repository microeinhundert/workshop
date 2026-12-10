import type { PackageManifest } from '#src/shared/model/package-manifest.ts';

/**
 * A workspace of the repository: its package name, its folder and its manifest, decoded once.
 */
export interface Workspace {
  /**
   * The folder, absolute.
   */
  readonly directory: string;
  /**
   * The folder relative to the repository root, with `/` separators; `.` for the root itself.
   */
  readonly folder: string;
  /**
   * The workspace's `package.json`, decoded.
   */
  readonly manifest: PackageManifest;
  /**
   * The package name.
   */
  readonly name: string;
}

/**
 * A repository read from its manifests.
 */
export interface Repository {
  /**
   * The workspace globs the root manifest declares, none for a repository of one package.
   */
  readonly globs: readonly string[];
  /**
   * The root `package.json`, decoded.
   */
  readonly manifest: PackageManifest;
  /**
   * The repository root, absolute.
   */
  readonly root: string;
  /**
   * The workspaces, sorted by folder.
   */
  readonly workspaces: readonly Workspace[];
}
