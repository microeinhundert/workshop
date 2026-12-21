import { signalProcess } from '@microeinhundert/effect-kit';
import { Effect, FileSystem, Function, Path, Random } from 'effect';

import { EngineLineUnusable } from '#src/shared/model/engine-line-failures.ts';

/**
 * A request's place on a permit line: the name of its ticket's file, which sorts it among the others in order of
 * arrival, who holds it, and the process that waits or runs with it.
 */
export interface Place {
  readonly holder: string;
  readonly name: string;
  readonly process: number;
}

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
 * Whether a process lives: any answer to the probe but that there is no such process, so that a process of another
 * user, which may not be signalled, lives. A process, unlike a time its holder last wrote, cannot look gone while the
 * host sleeps.
 */
export const isLive = (process: number) => {
  return Effect.map(
    signalProcess({
      group: false,
      id: process,
      signal: 'probe',
    }),
    (outcome) => {
      return outcome !== 'gone';
    },
  );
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
 * A random tag that sets a request's file apart from another's of the same name.
 */
export const randomTag = Random.nextIntBetween(0, 1_000_000_000);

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
