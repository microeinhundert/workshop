import { runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { COMMAND_SHUTDOWN_GRACE } from '#src/features/session/model/session-start-deadline.ts';
import { absentWhenUnreadable } from '#src/shared/lib/absent-when-unreadable.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The permission bits that let anyone execute a file.
 */
const EXECUTABLE_BITS = 0o111;

/**
 * The `PATH` of the environment the hook runs in, which Claude Code gives it from the session's start; none when unset.
 */
export const searchPath = sessionVariable('PATH');

/**
 * Whether a file exists, is a regular file and may be executed.
 */
const isExecutable = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(file));

  return Option.exists(info, (found) => {
    return found.type === 'File' && (found.mode & EXECUTABLE_BITS) !== 0;
  });
});

/**
 * Where the program of the given name is: the name itself when it holds a `/`, else the first executable file of that
 * name in a folder of the given `PATH`; none when it is not installed.
 */
export const findProgram = Effect.fn('findProgram')(function* (name: string, pathValue: Option.Option<string>) {
  const path = yield* Path.Path;

  if (pipe(name, String.includes('/'))) {
    return yield* Effect.findFirst([name], isExecutable);
  }

  const candidates = pipe(
    pathValue,
    Option.map(String.split(':')),
    Option.getOrElse(Array.empty<string>),
    Array.filterMap((folder) => {
      if (String.isEmpty(folder)) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(folder, name));
    }),
  );

  return yield* Effect.findFirst(candidates, isExecutable);
});

/**
 * What a tool's version command prints, standard output then standard error, run without a shell with the given `PATH`
 * so it finds the program {@link findProgram} found; none when it exits with anything but 0.
 */
export const versionOutput = Effect.fn('versionOutput')(function* (command: readonly [string, ...string[]], pathValue: Option.Option<string>) {
  const env = Option.match(pathValue, {
    onNone: Function.constant({}),
    onSome: (value) => {
      return {
        PATH: value,
      };
    },
  });

  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make(Array.headNonEmpty(command), Array.tailNonEmpty(command), {
      env,
      extendEnv: true,
      forceKillAfter: COMMAND_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return Option.liftPredicate(`${stdout}\n${stderr}`, () => {
    return exitCode === 0;
  });
});

/**
 * A pin file as found: where it is and its text.
 */
export interface FoundPinFile {
  readonly file: string;
  readonly text: string;
}

/**
 * The folders from the session's folder up to the repository root, which holds it, nearest first.
 */
const foldersUp = (path: Path.Path, folder: string, root: string): readonly string[] => {
  const parent = path.dirname(folder);

  if (folder === root || parent === folder) {
    return [folder];
  }

  return [folder, ...foldersUp(path, parent, root)];
};

/**
 * Whether a path is an existing regular file.
 */
const isRegularFile = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const info = yield* absentWhenUnreadable(fileSystem.stat(file));

  return Option.exists(info, (stat) => {
    return stat.type === 'File';
  });
});

/**
 * The folders a pin file is looked for in: from the session's folder up to the repository root.
 */
export interface PinFolders {
  readonly root: string;
  readonly session: string;
}

/**
 * The pin file at the given path, so a pin that names its file relative to its configuration reads that file and no
 * other; none when it is not a regular file.
 */
export const pinFileAt = Effect.fn('pinFileAt')(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const exists = yield* isRegularFile(file);

  if (!exists) {
    return Option.none<FoundPinFile>();
  }

  const text = yield* fileSystem.readFileString(file);

  return Option.some<FoundPinFile>({
    file,
    text,
  });
});

/**
 * The nearest pin file of the given name from the session's folder up to the repository root, so a session in a
 * subfolder reads the pin at the root; none when no folder holds it.
 */
export const nearestPinFile = Effect.fn('nearestPinFile')(function* (name: string, folders: PinFolders) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const candidates = Array.map(foldersUp(path, folders.session, folders.root), (folder) => {
    return path.join(folder, name);
  });

  const found = yield* Effect.findFirst(candidates, isRegularFile);

  return yield* Option.match(found, {
    onNone: () => {
      return Effect.succeed(Option.none<FoundPinFile>());
    },
    onSome: (file) => {
      return Effect.map(fileSystem.readFileString(file), (text) => {
        return Option.some<FoundPinFile>({
          file,
          text,
        });
      });
    },
  });
});
