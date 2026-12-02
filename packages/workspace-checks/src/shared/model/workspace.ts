/**
 * A workspace package as the repository checks read it: its folder relative to the repository root (`projects/studio/apps/site`), its
 * package name and the names of every package its manifest depends on, of any kind.
 */
export interface Workspace {
  readonly dependencies: readonly string[];
  readonly folder: string;
  readonly name: string;
}
