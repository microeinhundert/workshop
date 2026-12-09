import { Config, Effect, Option, String } from 'effect';

/**
 * An environment variable a service's `make` reads: its value where it is set and not empty, none otherwise. A
 * string read of an optional variable has nothing to refuse, so a layer that reads it does not fail.
 */
export const setVariable = (name: string) => {
  return Config.option(Config.String(name)).pipe(Config.map(Option.filter(String.isNonEmpty)));
};

/**
 * {@link setVariable} read where a command runs, outside a service's `make`: an optional string read from the
 * environment has no value it refuses, so only a broken provider fails it, as a defect.
 */
export const readSetVariable = Effect.fn('readSetVariable')(function* (name: string) {
  return yield* setVariable(name);
}, Effect.orDie);
