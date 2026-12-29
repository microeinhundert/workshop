import type { Option } from 'effect';

/**
 * A plugin for Unreal the workspace fetches rather than holds: where its archive
 * is, by what that is known to be the one that is meant, and what becomes of it.
 */
export interface PluginPin {
  readonly address: string;
  /**
   * What is kept of the archive, in patterns of its entries.
   */
  readonly entries: readonly string[];
  /**
   * The plugin's own name, that of its `.uplugin`.
   */
  readonly name: string;
  /**
   * The path of the stage's changes to it below the stage's root, none for a plugin it takes as it is.
   */
  readonly patch: Option.Option<string>;
  /**
   * The SHA-256 of the archive, in hexadecimal digits.
   */
  readonly sha256: string;
  /**
   * How many bytes the archive has.
   */
  readonly size: number;
  readonly version: string;
}

/**
 * What a message calls a plugin.
 */
export const pluginTitle = ({ name, version }: PluginPin) => {
  return `the plugin ${name} ${version}`;
};
