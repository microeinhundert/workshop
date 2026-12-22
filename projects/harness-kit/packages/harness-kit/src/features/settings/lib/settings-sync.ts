import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { type ConfigFailure, withFixLine } from '@microeinhundert/kit-foundation';
import { Array, Console, Data, Effect, FileSystem, Function, Option, Path, pipe } from 'effect';

import { CONFIG_FILE_NAMES, harnessConfigPathIn } from '#src/features/config/lib/config-discovery.ts';
import { activeConfig } from '#src/features/config/lib/policy-source.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { readSettings, type SettingsRead, writeSettings } from '#src/features/settings/api/settings-file.ts';
import { chainedPlace } from '#src/features/settings/lib/chained-place.ts';
import { checkedDrift, printedReports, printProjectOnly, settingsDrift } from '#src/features/settings/lib/settings-sync-policies.ts';
import { DEFAULT_RUNTIME, type HookBin, type HookTarget, KIT_BIN, KIT_PACKAGE, pluginTarget, PROJECT_TARGET, syncHooks } from '#src/features/settings/model/hook-settings.ts';
import { placedPermissions, projectOnlyNotes, protectionRules } from '#src/features/settings/model/permission-settings.ts';
import { SettingsConfigBroken, SettingsDrifted, SettingsScopeConflict } from '#src/features/settings/model/settings-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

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
        message: `Give either \`--root\` or \`--plugin\`, not both: \`--root ${shownName(root.value)}\` names a project's folder and its .claude/settings.json, \`--plugin ${shownName(plugin.value)}\` a plugin's folder and its hooks/hooks.json.`,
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
  /**
   * The kit's protection rules, where the file holds permission rules and a sandbox: a project's
   * `.claude/settings.json` does, a plugin's `hooks/hooks.json` cannot.
   */
  readonly protection: Option.Option<readonly string[]>;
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
    protection: Option.some(
      protectionRules({
        absolute: configFile,
        relative: config,
      }),
    ),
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
    protection: Option.none(),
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
 * The settings file of the scope and its configuration.
 */
const placeOf = (scope: SettingsScope, flag: Option.Option<string>) => {
  return SettingsScope.$match(scope, {
    Plugin: ({ folder }) => {
      return pluginPlace(folder, flag);
    },
    Project: ({ root }) => {
      return projectPlace(root, flag);
    },
  });
};

/**
 * The settings file of the scope and its configuration, loaded, with the protection rules every file of its `extend`
 * chain and every override's allow file adds (`chainedPlace`).
 */
const configuredPlace = Effect.fnUntraced(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const found = yield* placeOf(scope, flag).pipe(Effect.mapError(configBroken));
  const config = yield* activeConfig(found.configFile).pipe(Effect.mapError(configBroken));

  return {
    config,
    place: yield* chainedPlace(found, config),
  };
});

/**
 * The settings file of the scope, as it is (and as it was read) and as it is once synced with its configuration, with
 * the rules it holds that the configuration does not write, beside the configuration itself and the project's package
 * manager, which lays out where the hooks find the kit; fails with `SettingsConfigBroken` when the configuration cannot
 * be used or the package manager cannot be named.
 */
export const settingsOf = Effect.fn('settingsOf')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { config, place } = yield* configuredPlace(scope, flag);
  const manager = yield* projectPackageManager(place.root).pipe(Effect.provideService(PackageManagerChoice, config.packageManager), Effect.mapError(configBroken));
  const install = yield* kitInstall(place.root, manager, config.hookBin);
  const read: SettingsRead = yield* readSettings(place.file);

  const target = configuredTarget(place.target, config.hookRuntime, {
    bin: install.bin,
    manager,
  });

  const { foreign, synced } = placedPermissions(place.protection, {
    hooked: syncHooks(read.settings, target, config.policies),
    permissions: config.permissions,
    read: read.settings,
    sandbox: config.sandbox,
  });

  return {
    config,
    current: read.settings,
    foreign,
    kit: {
      ...install,
      manager,
    },
    place,
    projectOnly: projectOnlyNotes(place.protection, config),
    read,
    synced,
  };
});

/**
 * The given lines as a list, one `- ` item each.
 */
const listed = (lines: readonly string[]) => {
  return pipe(
    lines,
    Array.map((line) => {
      return `- ${line}`;
    }),
    Array.join('\n'),
  );
};

/**
 * The rules a sync dropped from a settings file because its configuration does not write them, and how to keep one.
 */
const droppedMessage = (place: Pick<SettingsPlace, 'configFile' | 'file'>, dropped: readonly string[]) => {
  return `Dropped the permission rules ${shownName(place.configFile)} does not write from ${shownName(place.file)}:\n${listed(dropped)}\nTo keep one, add it to \`permissions\` of ${shownName(place.configFile)}, or to .claude/settings.local.json for yourself, and sync again.`;
};

/**
 * Prints what a sync left out of the settings file: the rules it dropped, which the configuration does not write, and
 * the keys of a plugin's configuration only a project's settings hold.
 */
const printLeftOut = Effect.fnUntraced(function* (place: SettingsPlace, foreign: readonly string[], projectOnly: readonly string[]) {
  if (Array.isReadonlyArrayNonEmpty(foreign)) {
    yield* Console.log(droppedMessage(place, foreign));
  }

  yield* printProjectOnly(projectOnly);
});

/**
 * Writes what the configuration needs into the scope's settings file: a hook entry for each event with an active Policy
 * and none for the others, and in a project's settings the deny and ask rules (the kit's protection rules first) and
 * the sandbox, keeping every other setting and entry. The sync owns the deny and ask lists: it drops a rule the
 * configuration does not write and names it, so a rule a person still wants moves into the configuration (or into
 * `.claude/settings.local.json`, which the kit never writes). A file that already matches is left as it is.
 */
export const syncSettings = Effect.fn('syncSettings')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { current, foreign, kit, place, projectOnly, read, synced } = yield* settingsOf(scope, flag);

  if (!kit.installed) {
    yield* Console.log(`${shownName(place.root)} has no ${kit.bin.path} yet, which the hook entries run: run \`${kit.manager.install}\` there before the hooks run.`);
  }

  if (Array.isReadonlyArrayEmpty(settingsDrift(current, synced))) {
    yield* Console.log(`${shownName(place.file)} already has the settings ${shownName(place.configFile)} needs.`);
  } else {
    yield* writeSettings(place.file, synced, read);
    yield* Console.log(`Wrote the settings ${shownName(place.configFile)} needs into ${shownName(place.file)}.`);
  }

  yield* printLeftOut(place, foreign, projectOnly);

  return yield* printedReports(place);
});

/**
 * What drifted in a settings file, each way on its own line, and the step that clears it.
 */
export const driftMessage = (place: Pick<SettingsPlace, 'configFile' | 'file'>, drift: readonly string[]) => {
  const lines = listed(drift);

  return `${shownName(place.file)} does not match the harness configuration ${shownName(place.configFile)}:\n${lines}\nFix: run \`harness-kit settings sync\` with the same options, then commit the file.`;
};

/**
 * Fails with `SettingsDrifted`, naming each event whose entry is missing, stale or changed, each permission rule or
 * sandbox that differs and each rules target that is out of date, when the scope's settings file and rules do not
 * hold what the configuration needs.
 */
export const checkSettings = Effect.fn('checkSettings')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const { current, place, synced } = yield* settingsOf(scope, flag);
  const drift = yield* checkedDrift(place, current, synced);

  if (Array.isReadonlyArrayNonEmpty(drift)) {
    return yield* SettingsDrifted.make({
      file: place.file,
      message: driftMessage(place, drift),
    });
  }

  return yield* Console.log(`${shownName(place.file)} matches the harness configuration ${shownName(place.configFile)}.`);
});
