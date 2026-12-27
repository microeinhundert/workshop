/**
 * A configuration file being loaded: its absolute path, and every configuration file of its `extend` chain so far, this
 * one included, which a broken configuration still lets the agent edit.
 */
export interface ConfigFile {
  readonly files: readonly string[];
  readonly path: string;
}
