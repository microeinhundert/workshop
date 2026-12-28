import { absentWhenUnreadable, PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { findProgram, programVariables } from '#src/shared/api/program-lookup.ts';

/**
 * Whether the program of the given name is installed: the name itself when it holds a `/`, else an executable file of
 * that name in a folder of `PATH`.
 */
export const isInstalled = (name: string) => {
  return Effect.map(findProgram(name, [name]), Option.isSome);
};

/**
 * What a tool's version command prints, standard output then standard error, run without a shell with the hook's `PATH`
 * so it finds the program {@link isInstalled} found; none when it exits with anything but 0.
 */
export const versionOutput = Effect.fn('versionOutput')(function* (command: readonly [string, ...string[]]) {
  const env = yield* programVariables;

  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make(Array.headNonEmpty(command), Array.tailNonEmpty(command), {
      env,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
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
interface FoundPinFile {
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
interface PinFolders {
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
