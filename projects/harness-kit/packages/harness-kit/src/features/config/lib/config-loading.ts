import { Array, Effect, type FileSystem, Function, Option, Path, Predicate, Record, Struct } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { type EntryFolders, entryPolicies, extendEntries, uniqueEntries } from '#src/features/config/lib/config-entries.ts';
import { checkedAdapters, type ConfiguredAdapter, extendAdapters, fileAdapters } from '#src/features/config/model/config-adapters.ts';
import { withDefaultEntries } from '#src/features/config/model/config-extension.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import type { ConfigEntry, HarnessConfig } from '#src/features/config/model/harness-config.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { GatesConfig } from '#src/features/gate/model/gate.ts';
import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import type { ConfiguredPolicy } from '#src/features/project/model/policy-root.ts';
import { type ProjectLookup, projectLookup, type ProjectSettings, projectSettings } from '#src/features/project/model/project-settings.ts';
import type { Stacks } from '#src/features/project/model/stacks.ts';
import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';

/**
 * A loaded configuration: its adapters and entries once every `extend` is applied, the files of its `extend` chain, and
 * the gates, project lookup, package manager, stacks and tracker settings of the nearest file of the chain that sets
 * them.
 */
interface LoadedConfig {
  readonly adapters: readonly ConfiguredAdapter[];
  readonly entries: readonly ConfigEntry[];
  readonly entryFolders: EntryFolders;
  readonly files: readonly string[];
  readonly gates: Option.Option<GatesConfig>;
  readonly hookBin: Option.Option<string>;
  readonly hookRuntime: Option.Option<string>;
  readonly lookup: Option.Option<ProjectLookup>;
  readonly packageManager: Option.Option<SupportedPackageManager>;
  readonly stacks: Option.Option<Stacks>;
  readonly tracker: Option.Option<TrackerSettings>;
}

/**
 * What one configuration file sets itself: its adapters and entries, and its project lookup and stacks where it sets
 * them.
 */
type FileConfig = Omit<LoadedConfig, 'files'>;

/**
 * The given folder for each of the entries, by the entry's id.
 */
const foldersOf = (entries: readonly ConfigEntry[], folder: string): EntryFolders => {
  return Record.fromIterableWith(entries, (entry) => {
    return [entry.id, folder];
  });
};

/**
 * What a configuration file sets itself, its entries each with its own id, each of the kit's own adapters checked,
 * and its paths (adapter executables included) made absolute against its folder.
 */
const fileConfig = (path: Path.Path, file: ConfigFile, written: HarnessConfig) => {
  /**
   * A path the file names, made absolute against its folder.
   */
  const resolvePath = (relative: string) => {
    return path.resolve(path.dirname(file.path), relative);
  };

  return Effect.map(
    Effect.all([uniqueEntries(file, written.policies), checkedAdapters(file, fileAdapters(written.adapters ?? {}, resolvePath))], {
      concurrency: 1,
    }),
    ([entries, adapters]): FileConfig => {
      return {
        adapters,
        entries,
        entryFolders: foldersOf(entries, path.dirname(file.path)),
        gates: Option.fromUndefinedOr(written.gates),
        hookBin: Option.fromUndefinedOr(written.hookBin),
        hookRuntime: Option.fromUndefinedOr(written.hookRuntime),
        lookup: Option.map(Option.fromUndefinedOr(written.projects), (projects) => {
          return projectLookup(projects, {
            configFile: file.path,
            resolvePath,
          });
        }),
        packageManager: Option.fromUndefinedOr(written.packageManager),
        stacks: Option.fromUndefinedOr(written.stacks),
        tracker: Option.fromUndefinedOr(written.tracker),
      };
    },
  );
};

/**
 * The settings of a file that extends another: its own where it sets them, else those of the configuration it extends.
 */
const inheritedSettings = ({ central, local }: { readonly central: LoadedConfig; readonly local: FileConfig }) => {
  return {
    gates: Option.orElse(local.gates, Function.constant(central.gates)),
    hookBin: Option.orElse(local.hookBin, Function.constant(central.hookBin)),
    hookRuntime: Option.orElse(local.hookRuntime, Function.constant(central.hookRuntime)),
    lookup: Option.orElse(local.lookup, Function.constant(central.lookup)),
    packageManager: Option.orElse(local.packageManager, Function.constant(central.packageManager)),
    stacks: Option.orElse(local.stacks, Function.constant(central.stacks)),
    tracker: Option.orElse(local.tracker, Function.constant(central.tracker)),
  };
};

/**
 * Applies a file's own entries to the configuration it extends, once that one is loaded.
 */
const applyExtension = Effect.fnUntraced(function* (constructors: readonly PolicyConstructor[], file: ConfigFile, configs: { readonly central: LoadedConfig; readonly local: FileConfig }) {
  const { central, local } = configs;

  const entries = yield* extendEntries(
    constructors,
    {
      files: central.files,
      path: file.path,
    },
    {
      central: central.entries,
      folders: {
        central: central.entryFolders,
        local: local.entryFolders,
      },
      local: local.entries,
    },
  );

  const adapters = yield* extendAdapters(file, {
    central: central.adapters,
    local: local.adapters,
  });

  return {
    adapters,
    entries,
    entryFolders: Struct.assign(central.entryFolders, local.entryFolders),
    files: central.files,
    ...inheritedSettings(configs),
  };
});

/**
 * A configuration with the Policies that are on by default when it is the root of its `extend` chain, which extends
 * none; a configuration that extends another one gets them from the root.
 */
const withRootDefaults = (constructors: readonly PolicyConstructor[], config: HarnessConfig): HarnessConfig => {
  if (Predicate.isNotUndefined(config.extend)) {
    return config;
  }

  return {
    ...config,
    policies: withDefaultEntries(constructors, config.policies),
  };
};

/**
 * Loads the configuration file at the given path, reached through the `extend` chain of the given files, and every
 * configuration it extends, checking that each one only tightens the one it extends. The root of the chain, which
 * extends none, holds the Policies that are on by default unless it configures them itself.
 */
const loadConfigFile = Effect.fnUntraced(function* (constructors: readonly PolicyConstructor[], chain: readonly string[], configFile: string): Effect.fn.Return<LoadedConfig, ConfigFailure, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path;

  const file: ConfigFile = {
    files: Array.append(chain, configFile),
    path: configFile,
  };

  if (Array.contains(chain, configFile)) {
    return yield* invalidConfig(file, `its \`extend\` chain comes back to itself (${Array.join(file.files, ' → ')})`);
  }

  const config = yield* configModule(file);

  const local = yield* fileConfig(path, file, withRootDefaults(constructors, config));

  return yield* Option.match(Option.fromUndefinedOr(config.extend), {
    onNone: () => {
      return Effect.succeed({
        ...local,
        files: file.files,
      });
    },
    onSome: (extend) => {
      return Effect.flatMap(loadConfigFile(constructors, file.files, path.resolve(path.dirname(configFile), extend)), (central) => {
        return applyExtension(constructors, file, {
          central,
          local,
        });
      });
    },
  });
});

/**
 * The gates of a configuration that sets none: no derived gate.
 */
const NO_GATES: GatesConfig = {};

/**
 * A configuration as a hook uses it: its adapters, the files of its `extend` chain, its Policies, each with where it
 * runs, the settings its project resolver is built with, its gates, the bin its hook entries run (`hookBin`) and the
 * package manager it names.
 */
export interface UsableConfig {
  readonly adapters: readonly ConfiguredAdapter[];
  readonly files: readonly string[];
  readonly gates: GatesConfig;
  readonly hookBin: Option.Option<string>;
  readonly hookRuntime: Option.Option<string>;
  readonly packageManager: Option.Option<SupportedPackageManager>;
  readonly policies: readonly ConfiguredPolicy<ConstructorServices>[];
  readonly projects: ProjectSettings;
  readonly tracker: TrackerSettings;
}

/**
 * The adapters and Policies of the configuration at the given path, its Policies built with the given constructors, and
 * its project settings: fails with the configuration's failure when
 * it cannot be loaded, is invalid or loosens the configuration it extends.
 */
export const loadConfig = Effect.fn('loadConfig')(function* (constructors: readonly PolicyConstructor[], configFile: string) {
  const loaded = yield* loadConfigFile(constructors, [], configFile);
  const projects = projectSettings(loaded.lookup, loaded.stacks);

  const policies = yield* entryPolicies(
    constructors,
    {
      entryFolders: loaded.entryFolders,
      files: loaded.files,
      path: configFile,
    },
    projects,
  )(loaded.entries);

  const config: UsableConfig = {
    adapters: loaded.adapters,
    files: loaded.files,
    gates: Option.getOrElse(loaded.gates, Function.constant(NO_GATES)),
    hookBin: loaded.hookBin,
    hookRuntime: loaded.hookRuntime,
    packageManager: loaded.packageManager,
    policies,
    projects,
    tracker: Option.getOrElse(loaded.tracker, Function.constant({})),
  };

  return config;
});

/**
 * The Policies of the configuration at the given path, built with the given constructors, before they are placed: fails
 * with the configuration's failure when it cannot be loaded, is invalid or loosens the configuration it extends.
 */
export const configPolicies = (constructors: readonly PolicyConstructor[], configFile: string) => {
  return Effect.map(loadConfig(constructors, configFile), (config) => {
    return config.policies;
  });
};
