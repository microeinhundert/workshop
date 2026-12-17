import type { PackageExport } from '#src/shared/model/package-exports.ts';

/**
 * A package a workspace's manifest depends on, with the dependency fields that list it.
 */
export interface WorkspaceDependency {
  /**
   * The fields of the manifest that list it (`dependencies`, `devDependencies`, `optionalDependencies`,
   * `peerDependencies`), in the order of `DEPENDENCY_FIELDS` of `@microeinhundert/workspaces`.
   */
  readonly fields: readonly [string, ...string[]];
  /**
   * The package's name.
   */
  readonly name: string;
}

/**
 * A workspace package as the repository checks read it, from its manifest.
 */
export interface CheckedWorkspace {
  /**
   * Every package its manifest depends on, of any kind, each once with the fields that list it.
   */
  readonly dependencies: readonly WorkspaceDependency[];
  /**
   * Every target of its `exports`.
   */
  readonly exports: readonly PackageExport[];
  /**
   * Its folder relative to the repository root.
   */
  readonly folder: string;
  /**
   * Its package name.
   */
  readonly name: string;
  /**
   * Whether its manifest marks it `private`, kept from publishing; a package without the mark is published.
   */
  readonly private: boolean;
}
