import { type ConfigFailure, type ConfigFile, invalidConfig, loadChain, loosenedConfig } from '@microeinhundert/kit-foundation';
import { Array, Effect, type FileSystem, Function, Option, Path, Predicate, Record, Struct } from 'effect';

import { harnessConfigModule } from '#src/features/config/api/config-module.ts';
import { type EntryFiles, type EntryFolders, entryPolicies, extendEntries, uniqueEntries } from '#src/features/config/lib/config-entries.ts';
import { checkedAdapters, type ConfiguredAdapter, extendAdapters, fileAdapters } from '#src/features/config/model/config-adapters.ts';
import { type ConfigPlace, ownPlace } from '#src/features/config/model/config-place.ts';
import type { ConfigEntry, HarnessConfig } from '#src/features/config/model/harness-config.ts';
import { HARNESS_KIT_TOOL } from '#src/features/config/model/harness-kit-tool.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { GatesConfig } from '#src/features/gate/model/gate.ts';
import type { SupportedPackageManager } from '#src/features/package-manager/model/package-manager-layout.ts';
import { extendedPermissions, type NativePermissions, type SandboxConfig, sandboxLoosenings, writtenPermissions } from '#src/features/permissions/model/native-permissions.ts';
import type { ConfiguredPolicy } from '#src/features/project/model/policy-root.ts';
import { type ProjectLookup, projectLookup, type ProjectSettings, projectSettings } from '#src/features/project/model/project-settings.ts';
import type { Stacks } from '#src/features/project/model/stacks.ts';
import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';

/**
 * A loaded configuration: its adapters, entries and permission rules once every `extend` is applied, the files of its
 * `extend` chain, and the gates, project lookup, package manager, sandbox, stacks and tracker settings of the nearest
 * file of the chain that sets them.
 */
interface LoadedConfig {
  readonly adapters: readonly ConfiguredAdapter[];
  readonly entries: readonly ConfigEntry[];
  readonly entryFiles: EntryFiles;
  readonly entryFolders: EntryFolders;
  readonly files: readonly string[];
  readonly gates: Option.Option<GatesConfig>;
  readonly hookBin: Option.Option<string>;
  readonly hookRuntime: Option.Option<string>;
  readonly lookup: Option.Option<ProjectLookup>;
  readonly packageManager: Option.Option<SupportedPackageManager>;
  readonly permissions: NativePermissions;
  readonly sandbox: Option.Option<SandboxConfig>;
  readonly stacks: Option.Option<Stacks>;
  readonly tracker: Option.Option<TrackerSettings>;
}

/**
 * What one configuration file sets itself: its adapters and entries, and its project lookup and stacks where it sets
 * them.
 */
type FileConfig = Omit<LoadedConfig, 'files'>;

/**
 * A configuration file being loaded, with the folder the paths it declares start from: its own, or that of the place
 * the file is proposed for.
 */
interface PlacedFile {
  readonly file: ConfigFile;
  readonly folder: string;
}

/**
 * What gives each file of a chain the folder it counts as lying in: the folder of its place for the configuration the
 * chain starts with, its own for every other.
 */
const placedIn = (configFile: string, configPlace: ConfigPlace) => {
  return (path: Path.Path, file: ConfigFile): PlacedFile => {
    return {
      file,
      folder: path.dirname(file.path === configFile ? configPlace.path : file.path),
    };
  };
};

/**
 * Refuses a file of the chain that the configuration the chain starts with is proposed to replace: it is gone once
 * that one is in its place, so the chain would come back to itself there.
 */
const refuseReplaced = (configFile: string, configPlace: ConfigPlace, file: ConfigFile) => {
  if (file.path === configFile || !Array.contains([configPlace.path, configPlace.replaced], file.path)) {
    return Effect.void;
  }

  const proposed: ConfigFile = {
    files: file.files,
    path: configFile,
  };

  return invalidConfig(HARNESS_KIT_TOOL, proposed, `its \`extend\` chain comes back to ${file.path}, the configuration it is proposed to replace`);
};

/**
 * The given path for each of the entries, by the entry's id.
 */
const pathsOf = (entries: readonly ConfigEntry[], place: string) => {
  return Record.fromIterableWith(entries, (entry) => {
    return [entry.id, place];
  });
};

/**
 * What turns a path a file names into an absolute one, against the folder the file counts as lying in.
 */
const pathResolver = (path: Path.Path, folder: string) => {
  return (relative: string) => {
    return path.resolve(folder, relative);
  };
};

/**
 * What a configuration file sets itself, its entries each with its own id, each of the kit's own adapters checked,
 * and its paths (adapter executables included) made absolute against the folder it counts as lying in.
 */
const fileConfig = (path: Path.Path, { file, folder }: PlacedFile, written: HarnessConfig) => {
  const resolvePath = pathResolver(path, folder);

  return Effect.map(
    Effect.all([uniqueEntries(file, written.policies), checkedAdapters(file, fileAdapters(written.adapters ?? {}, resolvePath))], {
      concurrency: 1,
    }),
    ([entries, adapters]): FileConfig => {
      return {
        adapters,
        entries,
        entryFiles: pathsOf(entries, file.path),
        entryFolders: pathsOf(entries, folder),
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
        permissions: writtenPermissions(Option.fromUndefinedOr(written.permissions)),
        sandbox: Option.fromUndefinedOr(written.sandbox),
        stacks: Option.fromUndefinedOr(written.stacks),
        tracker: Option.fromUndefinedOr(written.tracker),
      };
    },
  );
};

/**
 * The settings of a file that extends another: its own where it sets them, else those of the configuration it extends;
 * its permission rules added to those of the configuration it extends.
 */
const inheritedSettings = ({ central, local }: { readonly central: LoadedConfig; readonly local: FileConfig }) => {
  return {
    gates: Option.orElse(local.gates, Function.constant(central.gates)),
    hookBin: Option.orElse(local.hookBin, Function.constant(central.hookBin)),
    hookRuntime: Option.orElse(local.hookRuntime, Function.constant(central.hookRuntime)),
    lookup: Option.orElse(local.lookup, Function.constant(central.lookup)),
    packageManager: Option.orElse(local.packageManager, Function.constant(central.packageManager)),
    permissions: extendedPermissions(central.permissions, local.permissions),
    sandbox: Option.orElse(central.sandbox, Function.constant(local.sandbox)),
    stacks: Option.orElse(local.stacks, Function.constant(central.stacks)),
    tracker: Option.orElse(local.tracker, Function.constant(central.tracker)),
  };
};

/**
 * Refuses a file whose `sandbox` replaces that of the configuration it extends.
 */
const refuseSandboxLoosenings = (file: ConfigFile, configs: { readonly central: LoadedConfig; readonly local: FileConfig }) => {
  const loosenings = sandboxLoosenings(configs.central.sandbox, configs.local.sandbox);

  if (!Array.isReadonlyArrayNonEmpty(loosenings)) {
    return Effect.void;
  }

  return loosenedConfig(HARNESS_KIT_TOOL, file, loosenings);
};

/**
 * The entries of a file once the configuration it extends is applied: fails where one of them loosens it.
 */
const extendedEntries = (constructors: readonly PolicyConstructor[], file: ConfigFile, { central, local }: { readonly central: LoadedConfig; readonly local: FileConfig }) => {
  return extendEntries(
    constructors,
    {
      files: central.files,
      path: file.path,
    },
    {
      central: central.entries,
      files: central.entryFiles,
      folders: {
        central: central.entryFolders,
        local: local.entryFolders,
      },
      local: local.entries,
    },
  );
};

/**
 * Applies a file's own entries to the configuration it extends, once that one is loaded.
 */
const applyExtension = Effect.fnUntraced(function* (constructors: readonly PolicyConstructor[], file: ConfigFile, configs: { readonly central: LoadedConfig; readonly local: FileConfig }) {
  const { central, local } = configs;

  yield* refuseSandboxLoosenings(file, configs);

  const entries = yield* extendedEntries(constructors, file, configs);

  const adapters = yield* extendAdapters(file, {
    central: central.adapters,
    local: local.adapters,
  });

  return {
    adapters,
    entries,
    entryFiles: Struct.assign(central.entryFiles, local.entryFiles),
    entryFolders: Struct.assign(central.entryFolders, local.entryFolders),
    files: central.files,
    ...inheritedSettings(configs),
  };
});

/**
 * The configuration a file holds, the path its `extend` names made absolute against the folder the file counts as
 * lying in.
 */
const readConfig = Effect.fnUntraced(function* ({ file, folder }: PlacedFile) {
  const path = yield* Path.Path;
  const written = yield* harnessConfigModule(file);

  if (Predicate.isUndefined(written.extend)) {
    return written;
  }

  const config: HarnessConfig = {
    ...written,
    extend: path.resolve(folder, written.extend),
  };

  return config;
});

/**
 * Loads the configuration file at the given path and every configuration it extends (`loadChain`), checking that each
 * one only tightens the one it extends. The paths the file declares start from the folder of its place, those of a
 * configuration it extends from that one's own.
 */
const loadConfigFile = (constructors: readonly PolicyConstructor[], configFile: string, configPlace: ConfigPlace) => {
  const placed = placedIn(configFile, configPlace);

  return loadChain<HarnessConfig, FileConfig, LoadedConfig, ConfigFailure, FileSystem.FileSystem | Path.Path>(HARNESS_KIT_TOOL, {
    extend: (file, configs) => {
      return applyExtension(constructors, file, configs);
    },
    extendOf: (config) => {
      return Option.fromUndefinedOr(config.extend);
    },
    own: (file, config) => {
      return Path.Path.use((path) => {
        return fileConfig(path, placed(path, file), config);
      });
    },
    read: (file) => {
      return Path.Path.use((path) => {
        return Effect.andThen(refuseReplaced(configFile, configPlace, file), readConfig(placed(path, file)));
      });
    },
    root: (file, local) => {
      return {
        ...local,
        files: file.files,
      };
    },
  })(configFile);
};

/**
 * The gates of a configuration that sets none: no derived gate.
 */
const NO_GATES: GatesConfig = {};

/**
 * A configuration as a hook uses it: its adapters, the files of its `extend` chain, its Policies, each with where it
 * runs, the settings its project resolver is built with, its gates and the package manager it names, and the native
 * permission rules and sandbox `harness-kit settings sync` writes.
 */
export interface UsableConfig {
  readonly adapters: readonly ConfiguredAdapter[];
  readonly files: readonly string[];
  readonly gates: GatesConfig;
  /**
   * The bin its hook entries run.
   */
  readonly hookBin: Option.Option<string>;
  readonly hookRuntime: Option.Option<string>;
  readonly packageManager: Option.Option<SupportedPackageManager>;
  readonly permissions: NativePermissions;
  readonly policies: readonly ConfiguredPolicy<ConstructorServices>[];
  readonly projects: ProjectSettings;
  readonly sandbox: Option.Option<SandboxConfig>;
  readonly tracker: TrackerSettings;
}

/**
 * The adapters and Policies of the configuration at the given path, its Policies built with the given constructors, and
 * its project settings: fails with the configuration's failure when
 * it cannot be loaded, is invalid or loosens the configuration it extends. The paths it declares are read as if it lay
 * at `configPlace`, its own path unless it is proposed for another; what a module imports still comes from its own.
 */
export const loadConfig = Effect.fn('loadConfig')(function* (constructors: readonly PolicyConstructor[], configFile: string, configPlace: ConfigPlace = ownPlace(configFile)) {
  const loaded = yield* loadConfigFile(constructors, configFile, configPlace);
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
    permissions: loaded.permissions,
    policies,
    projects,
    sandbox: loaded.sandbox,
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
