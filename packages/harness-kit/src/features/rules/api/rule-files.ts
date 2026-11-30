import { Array, Effect, FileSystem, Function, Option, Order, Path, pipe, String } from 'effect';

import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * A rule file to write: where it is copied from and its path below the target.
 */
export interface RuleFile {
  readonly destination: string;
  readonly source: string;
}

/**
 * The real path of a folder, or the folder as given when it cannot be resolved.
 */
const realOrGiven = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.realPath(folder).pipe(Effect.orElseSucceed(Function.constant(path.resolve(folder))));
});

/**
 * Whether a folder is the given one or lies below it.
 */
const within = (path: Path.Path, folder: string, parent: string): boolean => {
  const relative = path.relative(parent, folder);

  if (String.isEmpty(relative)) {
    return true;
  }

  return !pipe(relative, String.startsWith('..')) && !path.isAbsolute(relative);
};

/**
 * The real paths of the home folder and of the Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else
 * `~/.claude`), each when known.
 */
const HOME_AND_CONFIG = Effect.gen(function* () {
  const path = yield* Path.Path;
  const homeValue = yield* sessionVariable('HOME');
  const configured = yield* sessionVariable('CLAUDE_CONFIG_DIR');

  const configFolder = Option.orElse(configured, () => {
    return Option.map(homeValue, (found) => {
      return path.join(found, '.claude');
    });
  });

  return {
    config: yield* Effect.transposeOption(Option.map(configFolder, realOrGiven)),
    home: yield* Effect.transposeOption(Option.map(homeValue, realOrGiven)),
  };
});

/**
 * Whether a path is an existing folder.
 */
const isFolder = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* Effect.option(fileSystem.stat(folder));

  return Option.exists(info, (found) => {
    return found.type === 'Directory';
  });
});

/**
 * Why no rules are written into the session's folder, if they are not: it is no folder, it is the home folder, or it
 * is the Claude Code configuration folder (`CLAUDE_CONFIG_DIR`, else `~/.claude`) or lies inside it, compared as real
 * paths so a link to one of them counts as well.
 */
export const skipReason = Effect.fn('skipReason')(function* (folder: string) {
  const path = yield* Path.Path;

  if (!(yield* isFolder(folder))) {
    return Option.some(`${folder} is not a directory`);
  }

  const real = yield* realOrGiven(folder);
  const { config, home } = yield* HOME_AND_CONFIG;

  if (Option.contains(home, real)) {
    return Option.some(`${folder} is the home folder`);
  }

  if (
    Option.exists(config, (found) => {
      return within(path, real, found);
    })
  ) {
    return Option.some(`${folder} is the Claude Code configuration folder or lies inside it`);
  }

  return Option.none<string>();
});

/**
 * The rule files directly in a folder, every regular `*.md` file by name; none when the folder does not exist.
 */
export const ruleFilesIn = Effect.fn('ruleFilesIn')(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const exists = yield* fileSystem.exists(folder);

  if (!exists) {
    return Option.none<readonly string[]>();
  }

  const names = yield* fileSystem.readDirectory(folder);

  const files = yield* Effect.filter(Array.filter(names, String.endsWith('.md')), (name) => {
    return Effect.map(fileSystem.stat(path.join(folder, name)), (info) => {
      return info.type === 'File';
    });
  });

  return Option.some<readonly string[]>(Array.sort(files, Order.String));
});

/**
 * Empties the target folder and writes the given rule files into it, byte for byte; a target that ends up holding no
 * file is removed. Nothing outside the target is touched.
 */
export const refillTarget = Effect.fn('refillTarget')(function* (target: string, files: readonly RuleFile[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* fileSystem.remove(target, {
    force: true,
    recursive: true,
  });

  yield* Effect.forEach(
    files,
    (file) => {
      const destination = path.join(target, file.destination);

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(destination), {
          recursive: true,
        }),
        fileSystem.copyFile(file.source, destination),
      );
    },
    {
      concurrency: 1,
    },
  );
});
