import { Context } from 'effect';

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
 * The files of the configuration a hook loaded, which self-protection guards; the Policy source provides them to the
 * configured Policies. Where none is provided (a Policy run on its own, a broken configuration) it holds no files.
 */
export const ConfigChain = Context.Reference<ConfigChainFiles>('@microeinhundert/harness-kit/features/config/model/config-chain/ConfigChain', {
  defaultValue: () => {
    return {
      allowFiles: [],
      files: [],
    };
  },
});
