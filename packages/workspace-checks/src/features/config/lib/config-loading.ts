import { causeProblem, type ConfigFailure, type ConfigFile, ConfigUnloadable, type ExtendingConfigs, loadChain } from '@microeinhundert/kit-foundation';
import { Array, Duration, Effect, type FileSystem, Option, Path, Predicate, Schema, Struct } from 'effect';

import type { Check } from '#src/features/check/model/check.ts';
import { configModule } from '#src/features/config/api/config-module.ts';
import { entryChecks, extendEntries, type SourcedEntry, uniqueEntries, withDefaultEntries } from '#src/features/config/lib/config-entries.ts';
import type { CheckConstructor } from '#src/features/config/model/check-constructor.ts';
import type { ConfiguredEntry } from '#src/features/config/model/configured-entry.ts';
import { type RepositoryDescription, RepositoryDescriptionSchema } from '#src/features/config/model/repository-description.ts';
import type { WorkspaceChecksConfig } from '#src/features/config/model/workspace-checks-config.ts';
import { WORKSPACE_CHECKS_TOOL } from '#src/features/config/model/workspace-checks-tool.ts';

/**
 * How long loading the configuration may take, its modules and the configurations it extends included.
 */
export const CONFIG_LOAD_DEADLINE = Duration.seconds(5);

/**
 * The top-level fields of a configuration that describe the repository, each set by the nearest file of the chain that
 * sets it.
 */
export type DescriptionFields = Pick<WorkspaceChecksConfig, 'layout' | 'names' | 'naming' | 'projectFiles'>;

/**
 * What one configuration file sets itself: its entries, each with the file's path, the path of its baseline, made
 * absolute against its folder, where it sets one, and the fields that describe the repository it sets.
 */
interface FileConfig {
  readonly baseline: Option.Option<string>;
  readonly description: DescriptionFields;
  readonly entries: readonly SourcedEntry[];
}

/**
 * A configuration file with every configuration it extends applied, and the files of its `extend` chain.
 */
interface ChainConfig extends FileConfig {
  readonly files: readonly string[];
}

/**
 * What a configuration file sets itself, its entries each with its own id and its baseline's path made absolute
 * against its folder.
 */
const fileConfig = Effect.fnUntraced(function* (file: ConfigFile, written: WorkspaceChecksConfig) {
  const path = yield* Path.Path;
  const entries = yield* uniqueEntries(file, written.checks);

  const config: FileConfig = {
    baseline: Option.map(Option.fromUndefinedOr(written.baseline), (baseline) => {
      return path.resolve(path.dirname(file.path), baseline);
    }),
    description: Struct.pick(written, ['layout', 'names', 'naming', 'projectFiles']),
    entries,
  };

  return config;
});

/**
 * A configuration with the Checks that are on by default when it is the root of its `extend` chain, which extends
 * none; a configuration that extends another one gets them from the root.
 */
const withRootDefaults = (constructors: readonly CheckConstructor[], config: WorkspaceChecksConfig): WorkspaceChecksConfig => {
  if (Predicate.isNotUndefined(config.extend)) {
    return config;
  }

  return {
    ...config,
    checks: withDefaultEntries(constructors, config.checks),
  };
};

/**
 * A file's own settings applied to the configuration it extends: its entries merged by id, refusing a loosening, its
 * own baseline alone, since the baseline lives in the repository whose configuration a run loads (ADR 0030), and every
 * other top-level field it sets in place of the extended configuration's.
 */
const applyExtension = (constructors: readonly CheckConstructor[], file: ConfigFile, { central, local }: ExtendingConfigs<FileConfig, ChainConfig>) => {
  return Effect.map(
    extendEntries(constructors, file, {
      central: central.entries,
      local: local.entries,
    }),
    (entries): ChainConfig => {
      return {
        baseline: local.baseline,
        description: Struct.assign(central.description, local.description),
        entries,
        files: central.files,
      };
    },
  );
};

/**
 * Loads the configuration file at the given path and every configuration it extends (`loadChain`), checking that each
 * one only tightens the one it extends.
 */
const loadConfigFile = (constructors: readonly CheckConstructor[]) => {
  return loadChain<WorkspaceChecksConfig, FileConfig, ChainConfig, ConfigFailure, FileSystem.FileSystem | Path.Path>(WORKSPACE_CHECKS_TOOL, {
    extend: (file, configs) => {
      return applyExtension(constructors, file, configs);
    },
    extendOf: (config) => {
      return Option.fromUndefinedOr(config.extend);
    },
    own: (file, config) => {
      return fileConfig(file, withRootDefaults(constructors, config));
    },
    read: configModule,
    root: (file, local) => {
      return {
        ...local,
        files: file.files,
      };
    },
  });
};

/**
 * Applies the description's defaults to the fields a configuration's chain sets.
 */
const decodeDescription = Schema.decodeEffect(RepositoryDescriptionSchema);

/**
 * What a configuration says about the repository, given the fields its chain sets, each other field at its default.
 */
export const repositoryDescription = (fields: DescriptionFields) => {
  // The fields were decoded by the same Schemas when their files loaded, so decoding them again cannot fail.
  return Effect.orDie(decodeDescription(fields));
};

/**
 * A configuration as a run uses it: what it says about the repository, its Checks, the path of its baseline where the
 * loaded file sets one, and the files of its `extend` chain.
 */
export interface LoadedConfig {
  /**
   * The baseline's absolute path where the loaded file sets one; the run's default (at the repository root)
   * otherwise. A file it extends does not set it.
   */
  readonly baseline: Option.Option<string>;
  /**
   * The Checks that run, in the order of their entries: the extended configuration's first.
   */
  readonly checks: readonly Check[];
  /**
   * What the configuration says about the repository, the defaults applied where no file of the chain sets a field.
   */
  readonly description: RepositoryDescription;
  /**
   * The entries of the Checks, in the same order: what `workspace-checks explain` prints of each.
   */
  readonly entries: readonly ConfiguredEntry[];
  /**
   * The absolute paths of the configuration files of the `extend` chain, the extending file first.
   */
  readonly files: readonly string[];
}

/**
 * The failure for a configuration whose loading died or did not finish, with the given problem.
 */
const unfinished = (configFile: string, problem: string) => {
  return ConfigUnloadable.make({
    files: [configFile],
    fix: `Make ${configFile} and the modules it imports load without throwing or waiting, then run \`${WORKSPACE_CHECKS_TOOL.checkCommand}\` until it passes.`,
    message: `The ${WORKSPACE_CHECKS_TOOL.configNoun} ${configFile} could not be loaded: ${problem}.`,
  });
};

/**
 * The configuration at the given path with every configuration it extends, its entries built with the given
 * constructors: fails with the configuration's failure when it cannot be found or loaded, is invalid or loosens the
 * configuration it extends; a loading that dies or outlasts {@link CONFIG_LOAD_DEADLINE} fails as an unloadable
 * configuration.
 */
export const loadConfig = Effect.fn('loadConfig')(
  function* (constructors: readonly CheckConstructor[], configFile: string) {
    const loaded = yield* loadConfigFile(constructors)(configFile);

    const configured = yield* entryChecks(constructors, loaded.files, loaded.entries);

    const description = yield* repositoryDescription(loaded.description);

    const config: LoadedConfig = {
      baseline: loaded.baseline,
      checks: Array.map(configured, Struct.get('check')),
      description,
      entries: Array.map(configured, Struct.get('entry')),
      files: loaded.files,
    };

    return config;
  },
  (effect, _constructors, configFile) => {
    return effect.pipe(
      Effect.timeoutOrElse({
        duration: CONFIG_LOAD_DEADLINE,
        orElse: () => {
          return Effect.fail(unfinished(configFile, `it did not load within ${Duration.format(CONFIG_LOAD_DEADLINE)}`));
        },
      }),
      Effect.catchDefect((defect) => {
        return Effect.fail(unfinished(configFile, causeProblem(defect)));
      }),
    );
  },
);
