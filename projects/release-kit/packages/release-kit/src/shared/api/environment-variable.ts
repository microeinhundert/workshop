import { Config, Effect } from 'effect';

/**
 * An environment variable a service's `make` reads: its value where it is set, none otherwise (the environment's
 * `ConfigProvider` reads an empty value as unset). A string read of an optional variable
 * has nothing to refuse, so a layer that reads it does not fail.
 */
export const optionalVariable = (name: string) => {
  return Config.option(Config.String(name));
};

/**
 * {@link optionalVariable} read where a command runs, outside a service's `make`: an optional string read from the
 * environment has no value it refuses, so only a broken provider fails it, as a defect.
 */
export const readOptionalVariable = Effect.fn('readOptionalVariable')(function* (name: string) {
  return yield* optionalVariable(name);
}, Effect.orDie);
