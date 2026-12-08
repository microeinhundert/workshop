import { Config, Option, String } from 'effect';

/**
 * An environment variable a service's `make` reads: its value where it is set and not empty, none otherwise. A
 * string read of an optional variable has nothing to refuse, so a layer that reads it does not fail.
 */
export const setVariable = (name: string) => {
  return Config.option(Config.String(name)).pipe(Config.map(Option.filter(String.isNonEmpty)));
};
