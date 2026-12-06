import { Config, Effect } from 'effect';

/**
 * A variable of the environment the program runs in, if it is set: for a hook, the one Claude Code gives it from the
 * session's start, where a `NAME=value` in a screened command is only text to the hook and never reaches it; for the
 * package's build, the one it was started in (`HARNESS_KIT_DEBUG`, `debugEnabled`). A string setting fails to read
 * only when it is missing, which `Config.option` turns into none, so any other failure is a defect.
 */
export const sessionVariable = (name: string) => {
  return Config.option(Config.String(name)).pipe(Effect.orDie);
};
