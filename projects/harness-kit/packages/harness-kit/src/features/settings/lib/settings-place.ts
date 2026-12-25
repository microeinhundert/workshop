import { Array, Data, Effect, Option, Path } from 'effect';

import { CONFIG_FILE_NAMES, harnessConfigPathIn } from '#src/features/config/lib/config-discovery.ts';
import { type ConfigPlace, ownPlace } from '#src/features/config/model/config-place.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';
import { readSettings } from '#src/features/settings/api/settings-file.ts';
import { configBroken } from '#src/features/settings/model/config-broken.ts';
import { type HookTarget, pluginTarget, PROJECT_TARGET, type SettingsFile } from '#src/features/settings/model/hook-settings.ts';
import { hookedConfig } from '#src/features/settings/model/hooked-config.ts';
import { protectionRules } from '#src/features/settings/model/permission-settings.ts';
import { SettingsScopeConflict } from '#src/features/settings/model/settings-failures.ts';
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
 * A settings file and its configuration, with where that configuration counts as lying, the folder its hooks run the
 * kit from, and how its entries reach the kit.
 */
export interface SettingsPlace {
  readonly configFile: string;
  readonly configPlace: ConfigPlace;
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
 * A settings file, the folder it belongs to and the harness configuration it is synced with.
 */
type SettingsFiles = Pick<SettingsPlace, 'configFile' | 'file' | 'root'>;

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
 * The settings file of the scope and its configuration: the `.claude/settings.json` of the project folder `--root`
 * names, else of the repository root, or the `hooks/hooks.json` of the plugin's folder; the configuration is the one
 * `--config` names, else the one in that folder.
 */
export const settingsFiles = Effect.fn('settingsFiles')(function* (scope: SettingsScope, flag: Option.Option<string>) {
  const path = yield* Path.Path;

  const { file, root } = yield* SettingsScope.$match(scope, {
    Plugin: ({ folder }) => {
      return Effect.succeed({
        file: path.join('hooks', 'hooks.json'),
        root: path.resolve(folder),
      });
    },
    Project: (project) => {
      return Effect.map(projectRoot(project.root), (folder) => {
        return {
          file: path.join('.claude', 'settings.json'),
          root: folder,
        };
      });
    },
  });

  const files: SettingsFiles = {
    configFile: yield* harnessConfigPathIn(root, flag),
    file: path.join(root, file),
    root,
  };

  return files;
});

/**
 * Where a configuration counts as lying when its settings are worked out: at its own path ({@link ownConfigPlace}), or
 * at the path it is proposed for ({@link hookedConfigPlace}).
 */
export type ConfigPlacing = typeof hookedConfigPlace;

/**
 * The configuration's own path, which a sync writes into the settings.
 */
export const ownConfigPlace: ConfigPlacing = ({ configFile }) => {
  return Effect.succeed(ownPlace(configFile));
};

/**
 * The path of the configuration the hooks of a settings file run: the one their entries pass with `--config`, else the
 * one in the settings' folder. The given configuration's own path when they find none, or when it is one of two in
 * that folder; two without it fail, since nothing tells which of them it would replace.
 */
const hookedConfigFile = Effect.fnUntraced(function* ({ configFile, root }: SettingsFiles, settings: SettingsFile) {
  const path = yield* Path.Path;

  const passed = Option.map(hookedConfig(settings), (file) => {
    return path.resolve(root, file);
  });

  return yield* Effect.catchTags(harnessConfigPathIn(root, passed), {
    ConfigInvalid: (invalid) => {
      if (!Array.contains(invalid.files, configFile)) {
        return Effect.fail(invalid);
      }

      return Effect.succeed(configFile);
    },
    ConfigNotFound: () => {
      return Effect.succeed(configFile);
    },
  });
});

/**
 * Where a configuration would lie in place of the one the settings' hooks run ({@link hookedConfigFile}): at that one's
 * path, with its own extension. A configuration that already lies there replaces none.
 */
export const hookedConfigPlace = Effect.fn('hookedConfigPlace')(function* (files: SettingsFiles) {
  const path = yield* Path.Path;
  const { settings } = yield* readSettings(files.file);
  const replaced = yield* Effect.mapError(hookedConfigFile(files, settings), configBroken);
  const parsed = path.parse(replaced);

  const placed = path.format({
    dir: parsed.dir,
    ext: path.extname(files.configFile),
    name: parsed.name,
    root: parsed.root,
  });

  if (placed === files.configFile) {
    return ownPlace(placed);
  }

  const place: ConfigPlace = {
    path: placed,
    replaced,
  };

  return place;
});

/**
 * How the entries of a project's settings reach the kit; a configuration away from the folder is passed with
 * `--config`, since the hook would not find it.
 */
const projectTarget = (config: string): HookTarget => {
  if (Array.contains(CONFIG_FILE_NAMES, config)) {
    return PROJECT_TARGET;
  }

  return {
    ...PROJECT_TARGET,
    config: Option.some(config),
  };
};

/**
 * The settings file of the scope with its configuration at the given place: a project's settings hold the protection
 * rules, a plugin's hook file holds none and passes its configuration in every entry.
 */
export const settingsPlace = Effect.fnUntraced(function* (scope: SettingsScope, files: SettingsFiles, configPlace: ConfigPlace) {
  const path = yield* Path.Path;
  const config = path.relative(files.root, configPlace.path);

  return SettingsScope.$match(scope, {
    Plugin: (): SettingsPlace => {
      return {
        ...files,
        configPlace,
        protection: Option.none(),
        target: pluginTarget(config),
      };
    },
    Project: (): SettingsPlace => {
      return {
        ...files,
        configPlace,
        protection: Option.some(
          protectionRules({
            absolute: configPlace.path,
            relative: config,
          }),
        ),
        target: projectTarget(config),
      };
    },
  });
});
