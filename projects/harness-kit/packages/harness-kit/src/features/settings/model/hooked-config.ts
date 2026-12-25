import { Array, Option, pipe, Record, String } from 'effect';

import { isOwnHandler, type SettingsFile } from '#src/features/settings/model/hook-settings.ts';

/**
 * The configuration a hook entry of the kit passes, as `hookCommand` ends the command with it: relative to the folder
 * the settings belong to, which the variable in front of it names.
 */
const PASSED_CONFIG = / --config "\$\{?\w+\}?\/(?<file>[^"]+)"$/u;

/**
 * The configuration a handler's command passes with `--config`; none for a command that passes none.
 */
const passedConfig = (command: string) => {
  return pipe(
    command,
    String.match(PASSED_CONFIG),
    Option.flatMapNullishOr((match) => {
      return match.groups?.file;
    }),
  );
};

/**
 * The configuration the kit's hook entries of a settings file pass with `--config`, relative to the folder the settings
 * belong to: the first one an entry passes. None when they pass none, so the hooks find the configuration in that
 * folder on their own, and when the file holds no entry of the kit.
 */
export const hookedConfig = (settings: SettingsFile): Option.Option<string> => {
  return pipe(
    Record.values(settings.hooks ?? {}),
    Array.flatten,
    Array.flatMap((group) => {
      return Array.filter(group.hooks, isOwnHandler);
    }),
    Array.map((handler) => {
      return Option.flatMap(Option.fromUndefinedOr(handler.command), passedConfig);
    }),
    Option.firstSomeOf,
  );
};
