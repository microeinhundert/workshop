import { ConfigProvider, Effect, Option } from 'effect';

/**
 * What a build carries of the settings it was made with: their
 * variables, by their whole names, without those that were not set.
 */
export type BuiltVariables = { readonly [Name in string]: string };

/**
 * Reads a setting as the Launcher starts: what its build carries, which the environment
 * may replace only in a Launcher that is not packaged, so nobody changes an installed
 * one from outside. It replaces the setting as a whole, never a part of it.
 */
export const settingOfLauncher = Effect.fn('settingOfLauncher')(function* <Value, Failure>(setting: Effect.Effect<Option.Option<Value>, Failure>, built: BuiltVariables, isPackaged: boolean) {
  const carried = Effect.provideService(setting, ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(built));

  if (isPackaged) {
    return yield* carried;
  }

  const given = yield* setting;

  if (Option.isSome(given)) {
    return given;
  }

  return yield* carried;
});
