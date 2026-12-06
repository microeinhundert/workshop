import { configFileNames, configPathIn as kitConfigPathIn } from '@microeinhundert/kit-foundation';
import { Effect, Option } from 'effect';

import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';

/**
 * The names a configuration has at the repository root, in the order they are looked for.
 */
export const CONFIG_FILE_NAMES = [...configFileNames(HARNESS_KIT_TOOL)];

/**
 * The path of the configuration of the given folder, a repository root or a plugin's: the one `--config` names when it
 * is given, else the one `harness.config.ts` or `harness.config.json` in the folder.
 */
export const configPathIn = (root: string, flag: Option.Option<string>) => {
  return kitConfigPathIn(HARNESS_KIT_TOOL, root, flag);
};

/**
 * The path of the configuration to load: the one `--config` names when it is given (a plugin's hooks pass
 * `${CLAUDE_PLUGIN_ROOT}/harness.config.ts`), else the one `harness.config.ts` or `harness.config.json` at the
 * repository root (the git toplevel of `CLAUDE_PROJECT_DIR`, else of the working directory).
 */
export const configPath = (flag: Option.Option<string>) => {
  return Effect.flatMap(repositoryRoot(Option.none()), (root) => {
    return configPathIn(root, flag);
  });
};
