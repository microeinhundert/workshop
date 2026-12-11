import { configFileNames, configPathIn } from '@microeinhundert/kit-foundation';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Option, Path } from 'effect';

import { WORKSPACE_CHECKS_TOOL } from '#src/features/config/model/workspace-checks-tool.ts';

/**
 * The names a configuration has at the repository root, in the order they are looked for.
 */
export const CONFIG_FILE_NAMES = [...configFileNames(WORKSPACE_CHECKS_TOOL)];

/**
 * Where to look for the configuration: the file `--config` names, and the folder `--root` names.
 */
export interface ConfigLookup {
  /**
   * The configuration file to load instead of the one at the repository root.
   */
  readonly config: Option.Option<string>;
  /**
   * The repository root to look in instead of the one of the working directory.
   */
  readonly root: Option.Option<string>;
}

/**
 * The repository root: the given folder, else the nearest folder at or above the working directory whose
 * `package.json` declares `workspaces`.
 */
export const repositoryRootOf = (root: Option.Option<string>) => {
  return Option.match(root, {
    onNone: () => {
      return Path.Path.use((path) => {
        return workspaceRoot(path.resolve());
      });
    },
    onSome: Effect.succeed,
  });
};

/**
 * The path of the configuration to load: the one `--config` names when it is given, else the one
 * `workspace-checks.config.ts` or `workspace-checks.config.json` at the repository root.
 */
export const configPath = Effect.fn('configPath')(function* (lookup: ConfigLookup) {
  const root = yield* repositoryRootOf(lookup.root);

  return yield* configPathIn(WORKSPACE_CHECKS_TOOL, root, lookup.config);
});
