// @node-only: asks the program that started the process, which only Node has.

import { getEnv } from '@voidzero-dev/vite-task-client';
import { Array, ConfigProvider, Effect, Option, pipe, String } from 'effect';

/**
 * Where the variables of a task come from.
 */
interface TaskVariableSources {
  /**
   * Asks the runner of the task for a variable by its name.
   */
  readonly ask?: (name: string) => string | undefined;
  /**
   * The environment the runner gave the process.
   */
  readonly environment?: ConfigProvider.ConfigProvider;
}

/**
 * The variables of the environment for a build that `vp run` may have started. A cached task sees only the variables
 * its runner knows, so one the process lacks is asked of the runner, which then counts its value as an input of the
 * task: a build under another value runs again. Outside `vp run` it is the environment of the process alone. An empty
 * variable is a missing one from either, as `ConfigProvider.fromEnv` has it.
 */
export const taskVariables = ({ ask = getEnv, environment = ConfigProvider.fromEnv() }: TaskVariableSources = {}): ConfigProvider.ConfigProvider => {
  const runner = ConfigProvider.make((path) => {
    const name = pipe(path, Array.map(String.String), Array.join('_'));

    const answer = Effect.try({
      catch: (cause) => {
        return new ConfigProvider.SourceError({
          cause,
          message: `The runner of the task gave no answer for the variable ${name}.`,
        });
      },
      try: () => {
        return ask(name);
      },
    });

    return Effect.map(answer, (value) => {
      return pipe(Option.fromUndefinedOr(value), Option.filter(String.isNonEmpty), Option.map(ConfigProvider.makeValue), Option.getOrUndefined);
    });
  });

  return ConfigProvider.orElse(environment, runner);
};
