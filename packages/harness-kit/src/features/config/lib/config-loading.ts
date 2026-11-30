import { Array, Effect, type FileSystem, Function, Option, Path } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { entryPolicies, extendEntries, uniqueEntries } from '#src/features/config/lib/config-entries.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import type { ConfigEntry, HarnessConfig } from '#src/features/config/model/harness-config.ts';
import type { ConstructorServices, PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';
import type { ConfiguredPolicy } from '#src/features/project/model/policy-root.ts';
import { type ProjectLookup, projectLookup, type ProjectSettings, projectSettings } from '#src/features/project/model/project-settings.ts';
import type { Stacks } from '#src/features/project/model/stacks.ts';

/**
 * A loaded configuration: its entries once every `extend` is applied, the files of its `extend` chain, and the project
 * lookup and stacks of the nearest file of the chain that sets them.
 */
interface LoadedConfig {
  readonly entries: readonly ConfigEntry[];
  readonly files: readonly string[];
  readonly lookup: Option.Option<ProjectLookup>;
  readonly stacks: Option.Option<Stacks>;
}

/**
 * What one configuration file sets itself: its entries, and its project lookup and stacks where it sets them.
 */
type FileConfig = Omit<LoadedConfig, 'files'>;

/**
 * What a configuration file sets itself, its entries each with its own id and its paths made absolute against its
 * folder.
 */
const fileConfig = (path: Path.Path, file: ConfigFile, written: HarnessConfig) => {
  return Effect.map(uniqueEntries(file, written.policies), (entries): FileConfig => {
    return {
      entries,
      lookup: Option.map(Option.fromUndefinedOr(written.projects), (projects) => {
        return projectLookup(projects, {
          configFile: file.path,
          resolvePath: (relative) => {
            return path.resolve(path.dirname(file.path), relative);
          },
        });
      }),
      stacks: Option.fromUndefinedOr(written.stacks),
    };
  });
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
      local: local.entries,
    },
  );

  return {
    entries,
    files: central.files,
    lookup: Option.orElse(local.lookup, Function.constant(central.lookup)),
    stacks: Option.orElse(local.stacks, Function.constant(central.stacks)),
  };
});

/**
 * Loads the configuration file at the given path, reached through the `extend` chain of the given files, and every
 * configuration it extends, checking that each one only tightens the one it extends.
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

  const local = yield* fileConfig(path, file, config);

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
 * A configuration as a hook uses it: its Policies, each with where it runs, and the settings its project resolver is
 * built with.
 */
export interface UsableConfig {
  readonly policies: readonly ConfiguredPolicy<ConstructorServices>[];
  readonly projects: ProjectSettings;
}

/**
 * The configuration at the given path, built with the given constructors: fails with the configuration's failure when
 * it cannot be loaded, is invalid or loosens the configuration it extends.
 */
export const loadConfig = Effect.fn('loadConfig')(function* (constructors: readonly PolicyConstructor[], configFile: string) {
  const loaded = yield* loadConfigFile(constructors, [], configFile);
  const projects = projectSettings(loaded.lookup, loaded.stacks);

  const policies = yield* entryPolicies(
    constructors,
    {
      files: loaded.files,
      path: configFile,
    },
    projects.stacks,
  )(loaded.entries);

  return {
    policies,
    projects,
  } satisfies UsableConfig;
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
