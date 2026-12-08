import { Array, Effect, FileSystem, Option, Path } from 'effect';

import { ConfigInvalid, ConfigNotFound, ConfigUnloadable } from '#src/features/config/model/config-failures.ts';
import { configFileNames, type KitTool } from '#src/features/config/model/kit-tool.ts';

/**
 * Whether a file exists; one that cannot be looked at (a folder without permission) fails, naming the file.
 */
const exists = Effect.fn('exists')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.exists(file).pipe(
    Effect.mapError((error) => {
      return ConfigUnloadable.make({
        files: [file],
        fix: `Make ${file} and the folders above it readable by the user running the tool.`,
        message: `Whether ${file} exists could not be told: ${error.message}.`,
      });
    }),
  );
});

/**
 * The configuration the `--config` flag names, which must exist.
 */
const flaggedConfig = Effect.fn('flaggedConfig')(function* (tool: KitTool, flag: string) {
  const path = yield* Path.Path;
  const file = path.resolve(flag);

  if (yield* exists(file)) {
    return file;
  }

  return yield* ConfigNotFound.make({
    files: [file],
    fix: `Create ${file}, or give \`--config\` the path of an existing ${tool.configNoun}.`,
    message: `The ${tool.configNoun} ${file} that \`--config\` names does not exist.`,
  });
});

/**
 * The one configuration found in the given folder, or the failure for two of them.
 */
const requireOneConfig = (tool: KitTool, root: string) => {
  return (found: readonly [string, ...string[]]) => {
    if (Array.isReadonlyArrayNonEmpty(Array.drop(found, 1))) {
      return Effect.fail(
        ConfigInvalid.make({
          files: found,
          fix: 'Remove one of them.',
          message: `${root} holds both ${Array.join(configFileNames(tool), ' and ')}, and ${tool.name} cannot tell which one to use.`,
        }),
      );
    }

    return Effect.succeed(Array.headNonEmpty(found));
  };
};

/**
 * The one configuration in the given folder.
 */
const rootConfig = Effect.fn('rootConfig')(function* (tool: KitTool, root: string) {
  const path = yield* Path.Path;
  const names = configFileNames(tool);

  const candidates = Array.map(names, (name) => {
    return path.join(root, name);
  });

  const found = yield* Effect.filter(candidates, exists);

  return yield* Array.match(found, {
    onEmpty: () => {
      return Effect.fail(
        ConfigNotFound.make({
          files: candidates,
          fix: tool.missingConfigFix({
            json: path.join(root, names[1]),
            typescript: path.join(root, names[0]),
          }),
          message: `No ${tool.configNoun} was found in ${root}, the folder ${tool.name} searched: it holds neither ${Array.join(names, ' nor ')}.`,
        }),
      );
    },
    onNonEmpty: requireOneConfig(tool, root),
  });
});

/**
 * The path of the tool's configuration for the given folder: the one `--config` names when it is given, which must
 * exist, else the one `<configName>.ts` or `<configName>.json` in the folder, which must hold exactly one of them.
 */
export const configPathIn = (tool: KitTool, root: string, flag: Option.Option<string>) => {
  return Option.match(flag, {
    onNone: () => {
      return rootConfig(tool, root);
    },
    onSome: (flagged) => {
      return flaggedConfig(tool, flagged);
    },
  });
};
