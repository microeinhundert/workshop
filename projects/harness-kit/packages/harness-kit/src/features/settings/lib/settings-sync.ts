import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Array, Console, Data, Effect, FileSystem, Function, Option, Path, pipe } from 'effect';

import { CONFIG_FILE_NAMES, harnessConfigPathIn } from '#src/features/config/lib/config-discovery.ts';
import { activeConfig } from '#src/features/config/lib/policy-source.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { readSettings, writeSettings } from '#src/features/settings/api/settings-file.ts';
import { DEFAULT_RUNTIME, type HookBin, hookDrift, type HookTarget, KIT_BIN, KIT_PACKAGE, pluginTarget, PROJECT_TARGET, syncHooks } from '#src/features/settings/model/hook-settings.ts';
import { SettingsConfigBroken, SettingsDrifted, SettingsScopeConflict } from '#src/features/settings/model/settings-failures.ts';
import { existsWhenReadable } from '#src/shared/lib/absent-when-unreadable.ts';

/**
 * Which settings file to sync: the `.claude/settings.json` of a project, in the folder `--root` names or else at the
 * repository root, or the `hooks/hooks.json` of the plugin in the given folder.
 */
export type SettingsScope = Data.TaggedEnum<{
  readonly Plugin: {
    readonly folder: string;
  };
  readonly Project: {
    readonly root: Option.Option<string>;
  };
}>;

/**
 * Builds and matches settings scopes.
 */
export const SettingsScope = Data.taggedEnum<SettingsScope>();

/**
 * The scope the `--plugin` and `--root` flags name: the plugin's folder, else the project's; fails when both are given,
 * since each names the folder of a different settings file.
 */
export const settingsScope = (plugin: Option.Option<string>, root: Option.Option<string>) => {
  if (Option.isSome(plugin) && Option.isSome(root)) {
    return Effect.fail(
      SettingsScopeConflict.make({
        message: `Give either \`--root\` or \`--plugin\`, not both: \`--root ${root.value}\` names a project's folder and its .claude/settings.json, \`--plugin ${plugin.value}\` a plugin's folder and its hooks/hooks.json.`,
      }),
    );
  }

  return Effect.succeed(
    Option.match(plugin, {
      onNone: () => {
        return SettingsScope.Project({
          root,
        });
      },
      onSome: (folder) => {
        return SettingsScope.Plugin({
          folder,
        });
      },
    }),
  );
};

/**
 * A settings file, the harness configuration it is synced with, the folder its hooks run the kit from, and how its
 * entries reach the kit.
 */
interface SettingsPlace {
  readonly configFile: string;
  readonly file: string;
  readonly root: string;
  readonly target: HookTarget;
}

/**
 * The failure for a configuration the settings cannot be synced with, or a project whose package manager the kit cannot
 * name.
 */
const configBroken = (failure: ConfigFailure | PackageManagerFailure) => {
  return SettingsConfigBroken.make({
    message: withFixLine(failure),
  });
};

/**
 * The project folder `--root` names, else the repository root.
 */
const projectRoot = Effect.fn('projectRoot')(function* (folder: Option.Option<string>) {
  const path = yield* Path.Path;

  return yield* Option.match(folder, {
    onNone: () => {
      return repositoryRoot(Option.none());
    },
    onSome: (named) => {
      return Effect.succeed(path.resolve(named));
    },
  });
});

/**
 * The `.claude/settings.json` of the project folder `--root` names, else of the repository root, and its configuration;
 * a configuration away from the folder is passed with `--config`, since the hook would not find it.
 */
const projectPlace = Effect.fn('projectPlace')(function* (folder: Option.Option<string>, flag: Option.Option<string>) {
  const path = yield* Path.Path;
  const root = yield* projectRoot(folder);
  const configFile = yield* harnessConfigPathIn(root, flag);
  const config = path.relative(root, configFile);

  const place: SettingsPlace = {
    configFile,
    file: path.join(root, '.claude', 'settings.json'),
    root,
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
  const configFile = yield* harnessConfigPathIn(root, flag);

  const place: SettingsPlace = {
    configFile,
    file: path.join(root, 'hooks', 'hooks.json'),
    root,
    target: pluginTarget(path.relative(root, configFile)),
  };

  return place;
});

/**
 * Whether a file exists; a file that cannot be looked at counts as missing.
 */
const fileExists = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* existsWhenReadable(fileSystem.exists(file));
});

/**
 * Where the hook entries find the kit's bin, relative to `root` (or absolute), and whether it is there yet: the bin the
 * configuration names with `hookBin`, else the bundled bin of the first module folder of the package manager's layout
 * whose `@microeinhundert/harness-kit` holds it (pnpm's `node_modules/.pnpm/node_modules` too), else that of
 * `node_modules`.
 */
const kitInstall = Effect.fnUntraced(function* (root: string, manager: ProjectPackageManager, hookBin: Option.Option<string>) {
  const path = yield* Path.Path;

  if (Option.isSome(hookBin)) {
    const installed = yield* fileExists(path.resolve(root, hookBin.value));

    const bin: HookBin = {
      absolute: path.isAbsolute(hookBin.value),
      path: hookBin.value,
    };

    return {
      bin,
      installed,
    };
  }

  const candidates = Array.map(modulePaths(manager, KIT_PACKAGE), (folder) => {
    return `${folder}/${KIT_BIN}`;
  });

  const found = yield* Effect.findFirst(candidates, (candidate) => {
    return fileExists(path.join(root, candidate));
  });

  const bin: HookBin = {
    absolute: false,
    path: Option.getOrElse(found, () => {
      return Array.headNonEmpty(candidates);
    }),
  };

  return {
    bin,
    installed: Option.isSome(found),
  };
});

/**
 * Where the hook entries of a place find the kit and which Node program they run: the given bin, the package
 * manager's install command and its option that names the folder to install, a session start's check of the install
 * against the lockfile where the place's target asks for it and the manager records its install, and the
 * configuration's `hookRuntime`, else `node`.
 */
const configuredTarget = (target: HookTarget, hookRuntime: Option.Option<string>, { bin, manager }: { readonly bin: HookBin; readonly manager: ProjectPackageManager }): HookTarget => {
  return {
    ...target,
    bin,
    checksInstall: target.checksInstall && manager.recordsInstall,
    install: manager.install,
    rootOption: manager.rootOption,
    runtime: Option.getOrElse(hookRuntime, Function.constant(DEFAULT_RUNTIME)),
  };
};

/**
 * The settings file of the scope, as it is (with its JSON) and as it is once synced with its configuration, beside the
 * configuration itself and the project's package manager, which lays out where the hooks find the kit; fails with
 * `SettingsConfigBroken` when the configuration cannot be used or the package manager cannot be named.
 */
export const settingsOf = Effect.fn('settingsOf')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const place = yield* SettingsScope.$match(scope, {
    Plugin: ({ folder }) => {
      return pluginPlace(folder, flag);
    },
    Project: ({ root }) => {
      return projectPlace(root, flag);
    },
  }).pipe(Effect.mapError(configBroken));

  const config = yield* activeConfig(place.configFile).pipe(Effect.mapError(configBroken));
  const manager = yield* projectPackageManager(place.root).pipe(Effect.provideService(PackageManagerChoice, config.packageManager), Effect.mapError(configBroken));
  const install = yield* kitInstall(place.root, manager, config.hookBin);
  const read = yield* readSettings(place.file);

  const target = configuredTarget(place.target, config.hookRuntime, {
    bin: install.bin,
    manager,
  });

  return {
    config,
    current: read.settings,
    json: read.json,
    kit: {
      ...install,
      manager,
    },
    place,
    synced: syncHooks(read.settings, target, config.policies),
  };
});

/**
 * Writes the hook entries the configuration needs into the scope's settings file: an entry for each event with an
 * active Policy and none for the others, keeping every other setting and entry. A file that already matches is left
 * as it is.
 */
export const syncSettings = Effect.fn('syncSettings')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { current, json, kit, place, synced } = yield* settingsOf(scope, flag);

  if (!kit.installed) {
    yield* Console.log(`${place.root} has no ${kit.bin.path} yet, which the hook entries run: run \`${kit.manager.install}\` there before the hooks run.`);
  }

  if (Array.isReadonlyArrayEmpty(hookDrift(current, synced))) {
    return yield* Console.log(`${place.file} already has the hook entries ${place.configFile} needs.`);
  }

  yield* writeSettings(place.file, synced, json);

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
