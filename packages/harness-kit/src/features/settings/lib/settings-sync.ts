import { Array, Console, Effect, Option, Path, pipe } from 'effect';

import { CONFIG_FILE_NAMES, configPathIn } from '#src/features/config/lib/config-discovery.ts';
import { activeConfig } from '#src/features/config/lib/policy-source.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { readSettings, writeSettings } from '#src/features/settings/api/settings-file.ts';
import { hookDrift, type HookTarget, pluginTarget, PROJECT_TARGET, syncHooks } from '#src/features/settings/model/hook-settings.ts';
import { SettingsConfigBroken, SettingsDrifted } from '#src/features/settings/model/settings-failures.ts';

/**
 * Which settings file to sync: a project's `.claude/settings.json` (none) or the `hooks/hooks.json` of the plugin in
 * the given folder.
 */
export type SettingsScope = Option.Option<string>;

/**
 * A settings file, the harness configuration it is synced with, and how its entries reach the kit.
 */
interface SettingsPlace {
  readonly configFile: string;
  readonly file: string;
  readonly target: HookTarget;
}

/**
 * The failure for a configuration the settings cannot be synced with.
 */
const configBroken = (failure: ConfigFailure) => {
  return SettingsConfigBroken.make({
    message: `${failure.message}\nFix: ${failure.fix}`,
  });
};

/**
 * The `.claude/settings.json` of the repository root and its configuration; a configuration away from the root is
 * passed with `--config`, since the hook would not find it.
 */
const projectPlace = Effect.fn('projectPlace')(function* (flag: Option.Option<string>) {
  const path = yield* Path.Path;
  const root = yield* repositoryRoot(Option.none());
  const configFile = yield* configPathIn(root, flag);
  const config = path.relative(root, configFile);

  const place: SettingsPlace = {
    configFile,
    file: path.join(root, '.claude', 'settings.json'),
    target: Array.contains(CONFIG_FILE_NAMES, config)
      ? PROJECT_TARGET
      : {
          ...PROJECT_TARGET,
          config: Option.some(config),
        },
  };

  return place;
});

/**
 * The `hooks/hooks.json` of the plugin in the given folder and its configuration, which every entry passes with
 * `--config`.
 */
const pluginPlace = Effect.fn('pluginPlace')(function* (plugin: string, flag: Option.Option<string>) {
  const path = yield* Path.Path;
  const root = path.resolve(plugin);
  const configFile = yield* configPathIn(root, flag);

  const place: SettingsPlace = {
    configFile,
    file: path.join(root, 'hooks', 'hooks.json'),
    target: pluginTarget(path.relative(root, configFile)),
  };

  return place;
});

/**
 * The settings file of the scope, as it is and as it is once synced with its configuration, beside the configuration
 * itself; fails with `SettingsConfigBroken` when the configuration cannot be used.
 */
export const settingsOf = Effect.fn('settingsOf')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const place = yield* Option.match(scope, {
    onNone: () => {
      return projectPlace(flag);
    },
    onSome: (plugin) => {
      return pluginPlace(plugin, flag);
    },
  }).pipe(Effect.mapError(configBroken));

  const config = yield* activeConfig(place.configFile).pipe(Effect.mapError(configBroken));
  const current = yield* readSettings(place.file);

  return {
    config,
    current,
    place,
    synced: syncHooks(current, place.target, config.policies),
  };
});

/**
 * Writes the hook entries the configuration needs into the scope's settings file: an entry for each event with an
 * active Policy and none for the others, keeping every other setting and entry. A file that already matches is left
 * as it is.
 */
export const syncSettings = Effect.fn('syncSettings')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { current, place, synced } = yield* settingsOf(scope, flag);

  if (Array.isReadonlyArrayEmpty(hookDrift(current, synced))) {
    return yield* Console.log(`${place.file} already has the hook entries ${place.configFile} needs.`);
  }

  yield* writeSettings(place.file, synced);

  return yield* Console.log(`Wrote the hook entries ${place.configFile} needs into ${place.file}.`);
});

/**
 * What drifted in a settings file, each way on its own line, and the step that clears it.
 */
export const driftMessage = (place: Pick<SettingsPlace, 'configFile' | 'file'>, drift: readonly string[]) => {
  const lines = pipe(
    drift,
    Array.map((line) => {
      return `- ${line}`;
    }),
    Array.join('\n'),
  );

  return `${place.file} does not match the harness configuration ${place.configFile}:\n${lines}\nFix: run \`harness-kit settings sync\` with the same options, then commit the file.`;
};

/**
 * Fails with `SettingsDrifted`, naming each event whose entry is missing, stale or changed, when the scope's settings
 * file does not hold the hook entries the configuration needs.
 */
export const checkSettings = Effect.fn('checkSettings')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { current, place, synced } = yield* settingsOf(scope, flag);
  const drift = hookDrift(current, synced);

  if (Array.isReadonlyArrayNonEmpty(drift)) {
    return yield* SettingsDrifted.make({
      file: place.file,
      message: driftMessage(place, drift),
    });
  }

  return yield* Console.log(`${place.file} matches the harness configuration ${place.configFile}.`);
});
