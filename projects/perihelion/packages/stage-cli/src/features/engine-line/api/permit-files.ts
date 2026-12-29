import { Effect, FileSystem, Function, Path } from 'effect';

import { EngineLineUnusable } from '#src/features/engine-line/model/engine-line-failures.ts';

/**
 * Turns a failure of the line's folder into `EngineLineUnusable`, naming the folder and the cause.
 */
export const unusable = (folder: string) => {
  return Effect.mapError((cause: { readonly message: string }) => {
    return EngineLineUnusable.make({
      message: `The engine line in ${folder} could not be used: ${cause.message}`,
    });
  });
};

/**
 * The text of a file of the line; none where it is gone.
 */
export const readText = Effect.fnUntraced(function* (folder: string, name: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(folder, name)).pipe(Effect.asSome, Effect.catchReason('PlatformError', 'NotFound', Function.constant(Effect.succeedNone)), unusable(folder));
});

/**
 * Removes files of the line, each where it is there.
 */
export const removeFiles = Effect.fnUntraced(function* (folder: string, names: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem.remove(path.join(folder, name), {
        force: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  ).pipe(unusable(folder));
});
