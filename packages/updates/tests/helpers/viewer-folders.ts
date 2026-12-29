import { inRealTime, overridingFileSystem } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Equal, FileSystem, Function, Order, Path, Queue, Schedule } from 'effect';

import type { TestApp } from '#tests/helpers/install-runs.ts';

/**
 * How long, on the real clock, a test waits between two looks at a folder.
 */
const POLL = Duration.millis(5);

/**
 * The path of something in the folder an app keeps the viewer in.
 */
export const pathIn = Effect.fnUntraced(function* ({ folder }: TestApp, ...names: readonly string[]) {
  const path = yield* Path.Path;

  return path.join(folder, ...names);
});

/**
 * The names of what an app keeps in the folder of its viewers, in the order of the alphabet.
 */
export const viewersOf = Effect.fnUntraced(function* (app: TestApp) {
  const fileSystem = yield* FileSystem.FileSystem;
  const versions = yield* pathIn(app, 'versions');
  const names = yield* fileSystem.readDirectory(versions);

  return Array.sort(names, Order.String);
});

/**
 * A file system for an app that tells what the folder of its viewers held each time the app looked. An app looks as it
 * opens, and each time a viewer is said to work: only once it has removed what it had to for the time before.
 */
export const watchedFileSystem = Effect.fnUntraced(function* (app: TestApp) {
  const fileSystem = yield* FileSystem.FileSystem;
  const versions = yield* pathIn(app, 'versions');
  const looks = yield* Queue.unbounded<readonly string[]>();

  const watching = overridingFileSystem(fileSystem, {
    readDirectory: (folder, options) => {
      return Effect.tap(fileSystem.readDirectory(folder, options), (names) => {
        return Effect.when(Queue.offer(looks, Array.sort(names, Order.String)), Effect.succeed(folder === versions));
      });
    },
  });

  return {
    /**
     * What the folder held at this many looks, the next ones.
     */
    looksOf: (count: number) => {
      return Queue.takeN(looks, count).pipe(inRealTime('the looks at the folder of the viewers'));
    },
    watching,
  };
});

/**
 * Waits until an app keeps just these viewers and nothing of a removal is left, since it removes them while the one
 * that works goes on.
 */
export const untilOnlyLeft = Effect.fnUntraced(function* (app: TestApp, expected: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const removing = yield* pathIn(app, 'removing');

  /**
   * Whether the folders are as expected by now.
   */
  const isDone = Effect.gen(function* () {
    const isRemoving = yield* fileSystem.exists(removing);
    const viewers = yield* viewersOf(app);

    return !isRemoving && Equal.equals(viewers, expected);
  });

  yield* isDone.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(POLL),
      until: Function.identity<boolean>,
    }),
    inRealTime(`the removal down to ${Array.join(expected, ', ')}`),
  );
});
