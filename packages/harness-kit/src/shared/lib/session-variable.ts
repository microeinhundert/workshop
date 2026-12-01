import { Config, Effect } from 'effect';

/**
 * A variable of the environment the hook runs in, which Claude Code gives it from the session's start, if it is set; a
 * `NAME=value` in a screened command is only text to the hook and never reaches it. A string setting fails to read
 * only when it is missing, which `Config.option` turns into none, so any other failure is a defect.
 */
export const sessionVariable = (name: string) => {
  return Config.option(Config.String(name)).pipe(Effect.orDie);
};
