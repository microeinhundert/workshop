import { assert, layer } from '@effect/vitest';
import { writeFiles } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Exit, FileSystem, Option, Order, Path } from 'effect';
import { TestClock } from 'effect/testing';

import { latestGeneration, type NextBuild, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { interruptedAfterClaim } from '#tests/helpers/claim-interruption.ts';
import { awaitRecordedBuilds, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A git checkout without an index, whose stand-in `codegraph` builds one once released: its root, the base path of its
 * build logs, the folder they are in and its `codegraph`.
 */
const checkout = Effect.fnUntraced(function* () {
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
const firstBuild = (log: string): NextBuild => {
  return {
    generation: 1,
    log,
  };
};

/**
 * The build that follows the first of the logs whose base path is `log`.
 */
const secondBuild = (log: string): NextBuild => {
  return {
    generation: 2,
    log,
  };
};

/**
 * The names in the folder of the build logs, sorted.
 */
const logNames = Effect.fnUntraced(function* (folder: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const names = yield* fileSystem.readDirectory(folder);
  const sorted: readonly string[] = Array.sort(names, Order.String);

  return sorted;
});

layer(SESSION_STATE_LAYER)('The build logs the codegraph Policy claims', (it) => {
  it.effect('leaves no log behind when the start of a build is interrupted between claiming its generation and starting the build', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();

      yield* interruptedAfterClaim(startIndexBuild(bin, root, firstBuild(log)));
      const names = yield* logNames(folder);

      assert.deepStrictEqual(names, []);
    });
  });

  it.effect('leaves no log behind when closing the log it created dies', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, folder, log, root } = yield* checkout();

      const dyingClose = FileSystem.make({
        ...fileSystem,
        open: (file, options) => {
          return fileSystem.open(file, options).pipe(
            Effect.tap(
              Effect.addFinalizer(() => {
                return Effect.die('the close died');
              }),
            ),
          );
        },
      });

      const exit = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, dyingClose), Effect.exit);
      const names = yield* logNames(folder);

      assert.isTrue(Exit.isFailure(exit));
      assert.deepStrictEqual(names, []);
    });
  });

  it.effect('starts one build for the next generation: a second call that found the same generation stale loses the exclusive create', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log.1': 'Indexing\n',
      });

      const first = yield* startIndexBuild(bin, root, secondBuild(log));
      const second = yield* startIndexBuild(bin, root, secondBuild(log));
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));
      const names = yield* logNames(folder);

      assert.deepStrictEqual([first, second], [true, false]);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
      assert.deepStrictEqual(names, ['codegraph-index.log.2']);
    });
  });

  it.effect('gives a claim up, starting nothing, when a newer generation exists by then', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log.3': 'Indexing\n',
      });

      const started = yield* startIndexBuild(bin, root, secondBuild(log));
      const names = yield* logNames(folder);

      assert.isFalse(started);
      assert.deepStrictEqual(names, ['codegraph-index.log.3']);
    });
  });

  it.effect('reads the highest generation, a log without one, as the kit wrote before generations, as generation 0', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { folder, log } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log': 'Indexing\n',
      });
      const legacy = yield* latestGeneration(log);
      yield* writeFiles(folder, {
        'codegraph-index.log.9': 'Indexing\n',
        'codegraph-index.log.10': 'Indexing\n',
        'codegraph-index.log.x': 'Indexing\n',
      });
      const latest = yield* latestGeneration(log);

      assert.deepStrictEqual(
        legacy,
        Option.some({
          file: log,
          number: 0,
        }),
      );
      assert.deepStrictEqual(
        latest,
        Option.some({
          file: path.join(folder, 'codegraph-index.log.10'),
          number: 10,
        }),
      );
    });
  });

  it.effect('replaces the log the kit wrote before generations with generation 1, removing it once the build runs', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log': 'Indexing\n',
      });

      const started = yield* startIndexBuild(bin, root, firstBuild(log));
      const names = yield* logNames(folder);

      assert.isTrue(started);
      assert.deepStrictEqual(names, ['codegraph-index.log.1']);
    });
  });
});
