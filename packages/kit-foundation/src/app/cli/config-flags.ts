import { Array } from 'effect';
import { Flag, GlobalFlag } from 'effect/cli';

import { configFileNames, type KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * `--config <path>`: the tool's configuration every subcommand uses, instead of `<configName>.ts` or
 * `<configName>.json` at the repository root. Each tool makes its own once, at module scope, since a subcommand reads
 * the setting it was made as.
 */
export const configFlag = (tool: KitTool) => {
  return GlobalFlag.Setting('config')({
    flag: Flag.String('config').pipe(Flag.optional, Flag.withDescription(`The ${tool.configNoun} to use instead of ${Array.join(configFileNames(tool), ' or ')} at the repository root`)),
  });
};

/**
 * `--root <folder>`: a folder that must exist, which a command searches for the configuration (and whatever else the
 * tool's description names) instead of the repository root, for a caller that cannot run from the project.
 */
export const rootFlag = (description: string) => {
  return Flag.Directory('root', {
    mustExist: true,
  }).pipe(Flag.optional, Flag.withDescription(description));
};
