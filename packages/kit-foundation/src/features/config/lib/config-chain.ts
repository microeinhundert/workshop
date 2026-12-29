import { Array, Effect, type FileSystem, Option, Path } from 'effect';

import type { ConfigFailure } from '#src/features/config/model/config-failures.ts';
import type { ConfigFile } from '#src/features/config/model/config-file.ts';
import { invalidConfig } from '#src/features/config/model/config-refusals.ts';
import type { KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * A loaded configuration and the one it extends, while the first is applied to the second.
 */
export interface ExtendingConfigs<Local, Loaded> {
  readonly central: Loaded;
  readonly local: Local;
}

/**
 * How a tool loads one file of a chain of configurations that extend each other,
 * typed by the configuration a file holds (`Config`), what the tool makes of one
 * file alone (`Local`) and of a file with everything it extends (`Loaded`).
 */
export interface ChainSteps<Config, Local, Loaded, Failure, Requirements> {
  /**
   * Applies a file's own settings to the loaded configuration it
   * extends; the place to merge entries by id and refuse a loosening.
   */
  readonly extend: (file: ConfigFile, configs: ExtendingConfigs<Local, Loaded>) => Effect.Effect<Loaded, Failure, Requirements>;
  /**
   * The path the configuration's `extend` names, relative to its file; none for the root of the chain.
   */
  readonly extendOf: (config: Config) => Option.Option<string>;
  /**
   * What the file sets itself, such as its entries checked and its paths made absolute.
   */
  readonly own: (file: ConfigFile, config: Config) => Effect.Effect<Local, Failure, Requirements>;
  /**
   * The configuration the file holds (`configModule` with the tool's decoder).
   */
  readonly read: (file: ConfigFile) => Effect.Effect<Config, ConfigFailure, FileSystem.FileSystem | Path.Path>;
  /**
   * The loaded configuration of the root of the chain, which extends none.
   */
  readonly root: (file: ConfigFile, local: Local) => Loaded;
}

/**
 * Loads a tool's configuration file and every configuration it extends, each `extend` resolved against the folder of
 * the file that names it, root first: the root's own settings become the loaded configuration, and each file that
 * extends it is applied on top in turn. A chain that comes back to a file it already holds is an invalid configuration
 * naming the chain. Every failure carries the files of the chain so far.
 */
export const loadChain = <Config, Local, Loaded, Failure, Requirements>(tool: KitTool, steps: ChainSteps<Config, Local, Loaded, Failure, Requirements>) => {
  /**
   * Loads the file at the given path, reached through the `extend` chain of the given files, and every file it extends.
   */
  const loadFile = Effect.fnUntraced(function* (chain: readonly string[], configFile: string): Effect.fn.Return<Loaded, ConfigFailure | Failure, FileSystem.FileSystem | Path.Path | Requirements> {
    const path = yield* Path.Path;

    const file: ConfigFile = {
      files: Array.append(chain, configFile),
      path: configFile,
    };

    if (Array.contains(chain, configFile)) {
      return yield* invalidConfig(tool, file, `its \`extend\` chain comes back to itself (${Array.join(file.files, ' → ')})`);
    }

    const config = yield* steps.read(file);
    const local = yield* steps.own(file, config);

    return yield* Option.match(steps.extendOf(config), {
      onNone: () => {
        return Effect.succeed(steps.root(file, local));
      },
      onSome: (extend) => {
        return Effect.flatMap(loadFile(file.files, path.resolve(path.dirname(configFile), extend)), (central) => {
          return steps.extend(file, {
            central,
            local,
          });
        });
      },
    });
  });

  return (configFile: string) => {
    return loadFile([], configFile);
  };
};
