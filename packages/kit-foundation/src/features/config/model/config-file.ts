import { Array } from 'effect';

import { ConfigInvalid, ConfigLoosened, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * A configuration file being loaded: its absolute path, and every configuration file of its `extend` chain so far, this
 * one included, which a broken configuration still lets the agent edit.
 */
export interface ConfigFile {
  readonly files: readonly string[];
  readonly path: string;
}

/**
 * The failure for a configuration file that is not a valid configuration of the tool, with the given problem.
 */
export const invalidConfig = (tool: KitTool, file: ConfigFile, problem: string) => {
  return ConfigInvalid.make({
    files: file.files,
    fix: `Correct ${file.path}, then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} is invalid: ${problem}.`,
  });
};

/**
 * The failure for a configuration file that could not be loaded, with the given problem.
 */
export const unloadableConfig = (tool: KitTool, file: ConfigFile, problem: string) => {
  return ConfigUnloadable.make({
    files: file.files,
    fix: `Make ${file.path} load (a JSON file holds one JSON object; a TypeScript file default-exports \`defineConfig({ … })\` and imports only what resolves from its folder), then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${file.path} could not be loaded: ${problem}.`,
  });
};

/**
 * The failure for a configuration file that loosens the configuration it extends, listing each loosening.
 */
export const loosenedConfig = (tool: KitTool, file: ConfigFile, loosenings: readonly string[]) => {
  return ConfigLoosened.make({
    files: file.files,
    fix: `Remove those changes from ${file.path}: a configuration that extends another one may only ${tool.tightenings}. Loosen a ${tool.entryNoun} in the extended configuration itself.`,
    message: `The ${tool.configNoun} ${file.path} loosens the configuration it extends: ${Array.join(loosenings, '; ')}.`,
  });
};
