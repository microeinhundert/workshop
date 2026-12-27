import { Duration, Effect } from 'effect';

import { ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import { unloadableBy } from '#src/features/config/model/config-refusals.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';
import { causeProblem } from '#src/shared/model/cause-problem.ts';

/**
 * How long loading a configuration may take, its modules and the configurations it extends included.
 */
export const CONFIG_LOAD_DEADLINE = Duration.seconds(5);

/**
 * The failure for a configuration whose loading died or did not finish, with the given problem.
 */
const unfinishedConfig = (tool: KitTool, configFile: string, problem: string) => {
  return ConfigUnloadable.make({
    files: [configFile],
    fix: `Make ${configFile} and the modules it imports load without throwing or waiting, then run \`${tool.checkCommand}\` until it passes.`,
    message: `The ${tool.configNoun} ${configFile} could not be loaded: ${problem}.`,
  });
};

/**
 * The loading of the tool's configuration at the given path, failing as an unloadable configuration when it dies or
 * outlasts {@link CONFIG_LOAD_DEADLINE}; a module that never settles or a constructor that throws then fails with a fix
 * instead of holding the command or crashing it. Its other failures are kept.
 */
export const withLoadDeadline = (tool: KitTool, configFile: string) => {
  return <Success, Failure, Requirements>(loading: Effect.Effect<Success, Failure, Requirements>) => {
    return loading.pipe(
      Effect.timeoutOrElse({
        duration: CONFIG_LOAD_DEADLINE,
        orElse: () => {
          return Effect.fail(unfinishedConfig(tool, configFile, `it did not load within ${Duration.format(CONFIG_LOAD_DEADLINE)}`));
        },
      }),
      Effect.catchDefect((defect) => {
        return Effect.fail(unloadableBy(defect, unfinishedConfig(tool, configFile, causeProblem(defect))));
      }),
    );
  };
};
