import { Array, Effect, FileSystem, Function, Option, Path } from 'effect';

import { ConfigInvalid, ConfigNotFound } from '#src/features/config/model/config-failures.ts';
import { repositoryRoot } from '#src/features/project/api/repository-root.ts';

/**
 * The names a configuration has at the repository root, in the order they are looked for.
 */
export const CONFIG_FILE_NAMES = ['harness.config.ts', 'harness.config.json'];

/**
 * Whether a file exists; one that cannot be looked at counts as missing, and its loading says why.
 */
const exists = Effect.fn('exists')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  return yield* fileSystem.exists(file).pipe(Effect.orElseSucceed(Function.constFalse));
});

/**
 * The configuration the `--config` flag names, which must exist.
 */
const flaggedConfig = Effect.fn('flaggedConfig')(function* (flag: string) {
  const path = yield* Path.Path;
  const file = path.resolve(flag);

  if (yield* exists(file)) {
    return file;
  }

  return yield* ConfigNotFound.make({
    files: [file],
    fix: `Create ${file}, or give \`--config\` the path of an existing harness configuration.`,
    message: `The harness configuration ${file} that \`--config\` names does not exist.`,
  });
});

/**
 * The one configuration found at the given repository root, or the failure for two of them.
 */
const requireOneConfig = (root: string) => {
  return (found: readonly [string, ...string[]]) => {
    if (Array.isReadonlyArrayNonEmpty(Array.drop(found, 1))) {
      return Effect.fail(
        ConfigInvalid.make({
          files: found,
          fix: 'Remove one of them.',
          message: `${root} holds both ${Array.join(CONFIG_FILE_NAMES, ' and ')}, and harness-kit cannot tell which one to use.`,
        }),
      );
    }

    return Effect.succeed(Array.headNonEmpty(found));
  };
};

/**
 * The one configuration in the given folder.
 */
const rootConfig = Effect.fn('rootConfig')(function* (root: string) {
  const path = yield* Path.Path;

  const candidates = Array.map(CONFIG_FILE_NAMES, (name) => {
    return path.join(root, name);
  });

  const found = yield* Effect.filter(candidates, exists);

  return yield* Array.match(found, {
    onEmpty: () => {
      return Effect.fail(
        ConfigNotFound.make({
          files: candidates,
          fix: `Create ${path.join(root, 'harness.config.ts')} (\`export default defineConfig({ policies: [] })\` with \`defineConfig\` from \`@microeinhundert/harness-kit\`) or ${path.join(root, 'harness.config.json')}, or point harness-kit elsewhere: \`--config <path>\` names a configuration file, and \`--root <folder>\` the project folder that \`settings\` and \`config check\` search instead of the repository root of \`CLAUDE_PROJECT_DIR\` or the working directory.`,
          message: `No harness configuration was found in ${root}, the folder harness-kit searched: it holds neither ${Array.join(CONFIG_FILE_NAMES, ' nor ')}.`,
        }),
      );
    },
    onNonEmpty: requireOneConfig(root),
  });
});

/**
 * The path of the configuration of the given folder, a repository root or a plugin's: the one `--config` names when it
 * is given, else the one `harness.config.ts` or `harness.config.json` in the folder.
 */
export const configPathIn = (root: string, flag: Option.Option<string>) => {
  return Option.match(flag, {
    onNone: () => {
      return rootConfig(root);
    },
    onSome: flaggedConfig,
  });
};

/**
 * The path of the configuration to load: the one `--config` names when it is given (a plugin's hooks pass
 * `${CLAUDE_PLUGIN_ROOT}/harness.config.ts`), else the one `harness.config.ts` or `harness.config.json` at the
 * repository root (the git toplevel of `CLAUDE_PROJECT_DIR`, else of the working directory).
 */
export const configPath = (flag: Option.Option<string>) => {
  return Effect.flatMap(repositoryRoot(Option.none()), (root) => {
    return configPathIn(root, flag);
  });
};
