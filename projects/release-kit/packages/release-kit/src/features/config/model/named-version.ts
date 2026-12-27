/**
 * A version of a target, by its workspace's package name.
 */
export interface NamedVersion {
  readonly version: string;
  readonly workspace: string;
}
