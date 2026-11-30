import { Array, Effect, type FileSystem, Option, Path, Predicate } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { entryPolicies, extendEntries, uniqueEntries } from '#src/features/config/lib/config-entries.ts';
import { type ConfiguredAdapter, extendAdapters, fileAdapters } from '#src/features/config/model/config-adapters.ts';
import { withDefaultEntries } from '#src/features/config/model/config-extension.ts';
import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import { type ConfigFile, invalidConfig } from '#src/features/config/model/config-file.ts';
import type { ConfigEntry, HarnessConfig } from '#src/features/config/model/harness-config.ts';
import type { PolicyConstructor } from '#src/features/config/model/policy-constructor.ts';

/**
 * A loaded configuration: its adapters and entries once every `extend` is applied, and the files of its `extend`
 * chain.
 */
interface LoadedConfig {
  readonly adapters: readonly ConfiguredAdapter[];
  readonly entries: readonly ConfigEntry[];
  readonly files: readonly string[];
}

/**
 * Applies a file's own entries to the configuration it extends, once that one is loaded.
 */
const applyExtension = Effect.fnUntraced(function* (constructors: readonly PolicyConstructor[], file: ConfigFile, configs: { readonly central: LoadedConfig; readonly local: Omit<LoadedConfig, 'files'> }) {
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

  const adapters = yield* extendAdapters(file, {
    central: central.adapters,
    local: local.adapters,
  });

  return {
    adapters,
    entries,
    files: central.files,
  };
});

/**
 * A configuration file's own adapters, each executable resolved against the file's folder, and its own entries.
 */
const localConfig = Effect.fnUntraced(function* (file: ConfigFile, config: HarnessConfig) {
  const path = yield* Path.Path;
  const entries = yield* uniqueEntries(file, config.policies);

  const adapters = fileAdapters(config.adapters ?? {}, (executable) => {
    return path.resolve(path.dirname(file.path), executable);
  });

  return {
    adapters,
    entries,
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
  const local = yield* localConfig(file, withRootDefaults(constructors, config));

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
 * The adapters and Policies of the configuration at the given path, its Policies built with the given constructors,
 * and the files of its `extend` chain: fails with the configuration's failure when it cannot be loaded, is invalid or
 * loosens the configuration it extends.
 */
export const loadConfig = Effect.fn('loadConfig')(function* (constructors: readonly PolicyConstructor[], configFile: string) {
  const loaded = yield* loadConfigFile(constructors, [], configFile);

  const policies = yield* entryPolicies(
    constructors,
    {
      files: loaded.files,
      path: configFile,
    },
    loaded.entries,
  );

  return {
    adapters: loaded.adapters,
    files: loaded.files,
    policies,
  };
});

/**
 * The Policies of the configuration at the given path, built with the given constructors: fails with the
 * configuration's failure when it cannot be loaded, is invalid or loosens the configuration it extends.
 */
export const configPolicies = Effect.fn('configPolicies')(function* (constructors: readonly PolicyConstructor[], configFile: string) {
  const loaded = yield* loadConfig(constructors, configFile);

  return loaded.policies;
});
