import { Array, Effect, FileSystem, Order, Path } from 'effect';

import type { NextBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';

/**
 * A git checkout without an index, whose stand-in `codegraph` builds one once released: its root, the base path of its
 * build logs, the folder they are in and its `codegraph`. Once the test ends, a build it started is released and waited
 * for before the checkout is removed (`unindexedCheckout`), so the build's last writes never race the removal.
 */
export const checkout = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const root = yield* unindexedCheckout(0);
  const folder = path.join(root, '.git', 'harness-kit');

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
