import { absentWhenUnreadable } from '@microeinhundert/effect-kit';
import { Array, Effect, FileSystem, Function, Option, Path, pipe, Result, String } from 'effect';

import { sessionVariable } from '#src/shared/lib/session-variable.ts';
import { isProgramPath } from '#src/shared/model/program-path.ts';

/**
 * The `PATH` of the environment the hook runs in, which Claude Code gives it from the session's start; none when unset.
 */
const searchPath = sessionVariable('PATH');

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
 * Where a program of the given name may be: in each folder of `PATH`, its empty folders left out; nowhere when `PATH`
 * is not set.
 */
const placesOnPath = Effect.fnUntraced(function* (name: string) {
  const path = yield* Path.Path;
  const folders = yield* searchPath;

  return pipe(
    folders,
    Option.map(String.split(':')),
    Option.getOrElse(Array.empty<string>),
    Array.filterMap((folder) => {
      if (String.isEmpty(folder)) {
        return Result.failVoid;
      }

      return Result.succeed(path.join(folder, name));
    }),
  );
});

/**
 * Where a program is installed: the first executable file among the given places for one written as a path
 * (`isProgramPath`), which its caller resolves, or in the folders of `PATH` for a name; none when it is not installed.
 */
export const findProgram = Effect.fn('findProgram')(function* (program: string, places: readonly string[]) {
  const candidates = isProgramPath(program) ? places : yield* placesOnPath(program);

  return yield* Effect.findFirst(candidates, isExecutableFile);
});

/**
 * The variables a program the kit found runs with beside the hook's own: the `PATH` it was looked up on, as the
 * configuration's environment gives it.
 */
export const programVariables = Effect.map(searchPath, (variable): { readonly [Name in string]: string } => {
  return Option.match(variable, {
    onNone: Function.constant({}),
    onSome: (folders) => {
      return {
        PATH: folders,
      };
    },
  });
});
