import type { PackageExport } from '#src/shared/model/package-exports.ts';

/**
 * A workspace package as the repository checks read it, from its manifest.
 */
export interface Workspace {
  /**
   * The names of every package its manifest depends on, of any kind.
   */
  readonly dependencies: readonly string[];
  /**
   * Every target of its `exports`.
   */
  readonly exports: readonly PackageExport[];
  /**
   * Its folder relative to the repository root (`projects/atlas/apps/site`).
   */
  readonly folder: string;
  /**
   * Its package name.
   */
  readonly name: string;
}
