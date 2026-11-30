import { Context, type FileSystem, type Path } from 'effect';

/**
 * The files a loaded configuration consists of, as absolute paths:
 *
 * - `files`: every configuration file of its `extend` chain, the same files a broken configuration lets the agent edit.
 * - `allowFiles`: the user-level allow files its Policies' overrides name.
 */
export interface ConfigChainFiles {
  readonly allowFiles: readonly string[];
  readonly files: readonly string[];
}

/**
 * The files of the configuration a hook loaded, which self-protection guards; the Policy source provides it to the
 * Policies a configuration's constructors build.
 */
export class ConfigChain extends Context.Service<ConfigChain, ConfigChainFiles>()('@studio/harness-kit/features/config/model/config-chain/ConfigChain') {}

/**
 * The services a Policy built by a constructor may need, which the Policy source provides: the loaded configuration's
 * files, the file system and paths.
 */
export type PolicyServices = ConfigChain | FileSystem.FileSystem | Path.Path;
