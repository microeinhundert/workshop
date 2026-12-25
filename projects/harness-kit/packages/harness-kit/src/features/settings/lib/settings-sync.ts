import { existsWhenReadable } from '@microeinhundert/effect-kit';
import { Array, Console, Effect, FileSystem, Function, Option, Path, pipe } from 'effect';

import { activeConfig } from '#src/features/config/lib/policy-source.ts';
import { projectPackageManager } from '#src/features/package-manager/lib/project-package-manager.ts';
import { PackageManagerChoice } from '#src/features/package-manager/model/package-manager-choice.ts';
import { modulePaths, type ProjectPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { readSettings, type SettingsRead, writeSettings } from '#src/features/settings/api/settings-file.ts';
import { chainedPlace } from '#src/features/settings/lib/chained-place.ts';
import { type ConfigPlacing, ownConfigPlace, settingsFiles, settingsPlace, type SettingsPlace, type SettingsScope } from '#src/features/settings/lib/settings-place.ts';
import { checkedDrift, printedReports, printProjectOnly, settingsDrift } from '#src/features/settings/lib/settings-sync-policies.ts';
import { configBroken } from '#src/features/settings/model/config-broken.ts';
import { DEFAULT_RUNTIME, type HookBin, type HookTarget, KIT_BIN, KIT_PACKAGE, syncHooks } from '#src/features/settings/model/hook-settings.ts';
import { placedPermissions, projectOnlyNotes } from '#src/features/settings/model/permission-settings.ts';
import { SettingsDrifted } from '#src/features/settings/model/settings-failures.ts';
import { shownName } from '#src/shared/model/printed-text.ts';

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
 * The settings file of the scope and its configuration, loaded as it counts at the given place, with the protection
 * rules every file of its `extend` chain and every override's allow file adds (`chainedPlace`).
 */
const configuredPlace = Effect.fnUntraced(function* (scope: SettingsScope, flag: Option.Option<string>, placing: ConfigPlacing) {
  const files = yield* settingsFiles(scope, flag).pipe(Effect.mapError(configBroken));
  const configPlace = yield* placing(files);
  const place = yield* settingsPlace(scope, files, configPlace);
  const config = yield* activeConfig(place.configFile, configPlace).pipe(Effect.mapError(configBroken));

  return {
    config,
    place: yield* chainedPlace(place, config),
  };
});

/**
 * The settings file of the scope, as it is (and as it was read) and as it is once synced with its configuration, with
 * the rules it holds that the configuration does not write, beside the configuration itself and the project's package
 * manager, which lays out where the hooks find the kit; fails with `SettingsConfigBroken` when the configuration cannot
 * be used or the package manager cannot be named. The configuration counts as lying at its own path unless `placing`
 * gives another.
 */
export const settingsOf = Effect.fn('settingsOf')(function* (scope: SettingsScope, flag: Option.Option<string>, placing: ConfigPlacing = ownConfigPlace) {
  const { config, place } = yield* configuredPlace(scope, flag, placing);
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
 * A settings place as the message on its drift reads it.
 */
type DriftedPlace = Pick<SettingsPlace, 'configFile' | 'configPlace' | 'file' | 'target'>;

/**
 * The step that clears a drift: the sync, for a configuration in its place; for one proposed for another place, first
 * putting it there (and removing the one it replaces, where that has another format), then a sync that names that
 * place where the hook entries pass it, since one with the same options would write the path it lies at now into the
 * settings.
 */
const driftFix = ({ configFile, configPlace, target }: DriftedPlace) => {
  if (configFile === configPlace.path) {
    return 'run `harness-kit settings sync` with the same options, then commit the file';
  }

  const placed = shownName(configPlace.path);
  const removed = configPlace.path === configPlace.replaced ? '' : `remove ${shownName(configPlace.replaced)}, `;
  const option = Option.isSome(target.config) ? `\`--config ${placed}\`` : 'no `--config`';

  return `put ${shownName(configFile)} at ${placed}, ${removed}run \`harness-kit settings sync\` with the same options but ${option}, then commit the files`;
};

/**
 * What drifted in a settings file, each way on its own line, and the step that clears it.
 */
export const driftMessage = (place: DriftedPlace, drift: readonly string[]) => {
  const lines = listed(drift);

  return `${shownName(place.file)} does not match the harness configuration ${shownName(place.configFile)}:\n${lines}\nFix: ${driftFix(place)}.`;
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
