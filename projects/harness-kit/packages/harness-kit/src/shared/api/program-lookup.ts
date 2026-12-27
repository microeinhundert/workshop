import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Option, Path, pipe, Result, String } from 'effect';

/**
 * The execute bits of a file's mode, for its owner, its group and everyone else.
 */
const EXECUTE_BITS = 0o111;

/**
 * Whether a path names a regular file someone may execute; a path that is missing, cannot be read or loops names none
 * (`absentWhenUnreadable`), and any other failure is a defect.
 */
const isExecutableFile = (file: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return absentWhenUnreadable(fileSystem.stat(file));
  }).pipe(
    Effect.map((info) => {
      return Option.exists(info, (found) => {
        return found.type === 'File' && (found.mode & EXECUTE_BITS) !== 0;
      });
    }),
  );
};

/**
 * The first of the given paths that names an executable file; none when none of them does.
 */
export const firstExecutable = (files: readonly string[]) => {
  return Effect.findFirst(files, isExecutableFile);
};

/**
 * The first executable file of the given name in a folder of the given `PATH`, its empty folders left out; none when no
 * folder holds one or `PATH` is not set.
 */
export const executableOnPath = Effect.fnUntraced(function* (name: string, pathValue: Option.Option<string>) {
  const path = yield* Path.Path;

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

  return yield* firstExecutable(candidates);
});
