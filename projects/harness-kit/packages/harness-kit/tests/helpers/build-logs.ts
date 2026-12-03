import { Array, Duration, Effect, FileSystem, Function, Order, Path, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import type { NextBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { releaseBuild, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';

/**
 * The text of every log in `folder`; none while the folder or a log is missing, since a build may not have written it yet.
 */
const logTexts = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const names = yield* fileSystem.readDirectory(folder).pipe(
    Effect.catchReason('PlatformError', 'NotFound', () => {
      return Effect.succeed(Array.empty<string>());
    }),
  );

  return yield* Effect.forEach(
    names,
    (name) => {
      return fileSystem.readFileString(path.join(folder, name)).pipe(
        Effect.catchReason('PlatformError', 'NotFound', () => {
          return Effect.succeed('');
        }),
      );
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Waits, on the real clock, until a build started in the checkout at `root` has ended: no build started, or a log in
 * `folder` holds the end line; looks every 50 milliseconds, for at most 10 seconds, and gives up quietly.
 */
const settledBuilds = (root: string, folder: string) => {
  /**
   * Whether no build started, or one ended.
   */
  const ended = Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const started = yield* fileSystem.exists(path.join(root, 'codegraph-builds'));
    const texts = yield* logTexts(folder);

    return !started || Array.some(texts, String.includes('ended with exit code'));
  });

  return ended.pipe(
    Effect.filterOrFail(Function.identity),
    Effect.retry(
      Schedule.spaced(Duration.millis(50)).pipe(
        Schedule.upTo({
          duration: Duration.seconds(10),
        }),
      ),
    ),
    Effect.ignore,
    TestClock.withLive,
  );
};

/**
 * A git checkout without an index, whose stand-in `codegraph` builds one once released: its root, the base path of its
 * build logs, the folder they are in and its `codegraph`. Once the test ends, a build it started is released and waited
 * for before the checkout is removed, so the build's last writes never race the removal.
 */
export const checkout = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const root = yield* unindexedCheckout(0);
  const folder = path.join(root, '.git', 'harness-kit');

  yield* Effect.addFinalizer(() => {
    return releaseBuild(root).pipe(Effect.ignore, Effect.andThen(settledBuilds(root, folder)));
  });

  return {
    bin: path.join(root, 'node_modules', '.bin', 'codegraph'),
    folder,
    log: path.join(folder, 'codegraph-index.log'),
    root,
  };
});

/**
 * The first build of the logs whose base path is `log`.
 */
export const firstBuild = (log: string): NextBuild => {
  return {
    generation: 1,
    log,
  };
};

/**
 * The build that follows the first of the logs whose base path is `log`.
 */
export const secondBuild = (log: string): NextBuild => {
  return {
    generation: 2,
    log,
  };
};

/**
 * The logs in the build logs' folder, by name, with their text, sorted by name.
 */
export const logsIn = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const names = yield* fileSystem.readDirectory(folder);

  return yield* Effect.forEach(
    Array.sort(names, Order.String),
    (name) => {
      return Effect.map(fileSystem.readFileString(path.join(folder, name)), (text) => {
        return `${name}: ${text}`;
      });
    },
    {
      concurrency: 1,
    },
  );
});

/**
 * Whether the stand-in `codegraph` of the checkout at `root` started a build.
 */
export const buildStarted = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.exists(path.join(root, 'codegraph-builds'));
});
