import { assert, layer } from '@effect/vitest';
import { pausingSpawner, printingSpawner, signalledSpawner, unspawnableSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, Exit, FileSystem, Number, Option, Order, Path, PlatformError, Ref, Struct } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { latestGeneration, startIndexBuild } from '#src/features/codegraph/api/codegraph-build.ts';
import { buildStarted, checkout, firstBuild, logsIn, secondBuild } from '#tests/helpers/build-logs.ts';
import { interruptedWhilePaused, PAUSE, pausingListing, pausingOpen } from '#tests/helpers/claim-interruption.ts';
import { awaitRecordedBuilds } from '#tests/helpers/fake-codegraph.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

layer(SESSION_STATE_LAYER)('The build logs the codegraph Policy claims', (it) => {
  it.effect('keeps the claimed log, which reads as stale later, when the call is interrupted right after claiming its generation', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      const fileSystem = yield* pausingOpen;

      yield* interruptedWhilePaused(startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem)));
      const logs = yield* logsIn(folder);
      const started = yield* buildStarted(root);

      assert.deepStrictEqual(logs, ['codegraph-index.log.1: ']);
      assert.isFalse(started);
    });
  });

  it.effect('keeps the claimed log when the call is interrupted after listing the generations again, before the build starts', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      const fileSystem = yield* pausingListing;

      yield* interruptedWhilePaused(startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem)));
      const logs = yield* logsIn(folder);
      const started = yield* buildStarted(root);

      assert.deepStrictEqual(logs, ['codegraph-index.log.1: ']);
      assert.isFalse(started);
    });
  });

  it.effect('keeps the log of a build whose start is interrupted while its process runs', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();

      yield* interruptedWhilePaused(startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, pausingSpawner(PAUSE))));
      const logs = yield* logsIn(folder);

      assert.deepStrictEqual(logs, ['codegraph-index.log.1: ']);
    });
  });

  it.effect('keeps the log of a build whose start a signal ended, since its process ran', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();

      const exit = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner), Effect.exit);
      const logs = yield* logsIn(folder);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('ProcessSignalled'));
      assert.deepStrictEqual(logs, ['codegraph-index.log.1: ']);
    });
  });

  it.effect('removes the claimed log when the build’s process cannot be started, and fails', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();

      const exit = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner), Effect.exit);
      const logs = yield* logsIn(folder);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('PlatformError'));
      assert.deepStrictEqual(logs, []);
    });
  });

  it.effect('removes the claimed log and starts nothing when listing the generations again fails', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, folder, log, root } = yield* checkout();

      const unlistable = FileSystem.make({
        ...fileSystem,
        readDirectory: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'readDirectory',
              module: 'FileSystem',
            }),
          );
        },
      });

      const exit = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, unlistable), Effect.exit);
      const logs = yield* logsIn(folder);
      const started = yield* buildStarted(root);

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('PlatformError'));
      assert.deepStrictEqual(logs, []);
      assert.isFalse(started);
    });
  });

  it.effect('keeps the claim and starts the build when closing the log it created dies', () => {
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

      const started = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, dyingClose));
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));
      const names = yield* fileSystem.readDirectory(folder);

      assert.isTrue(started);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
      assert.deepStrictEqual(names, ['codegraph-index.log.1']);
    });
  });

  it.effect('starts the build even when the older generations cannot be listed for removal once it runs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log': 'Indexing\n',
      });

      const listings = yield* Ref.make(0);

      const unlistable = FileSystem.make({
        ...fileSystem,
        readDirectory: Effect.fnUntraced(function* (path: string, options?: Parameters<FileSystem.FileSystem['readDirectory']>[1]) {
          const earlier = yield* Ref.getAndUpdate(listings, Number.increment);

          if (earlier > 0) {
            return yield* Effect.die('the listing died');
          }

          return yield* fileSystem.readDirectory(path, options);
        }),
      });

      const started = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(FileSystem.FileSystem, unlistable), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));
      const names = yield* fileSystem.readDirectory(folder);

      assert.isTrue(started);
      assert.deepStrictEqual(Array.sort(names, Order.String), ['codegraph-index.log', 'codegraph-index.log.1']);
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
      const fileSystem = yield* FileSystem.FileSystem;
      const names = yield* fileSystem.readDirectory(folder);

      assert.deepStrictEqual([first, second], [true, false]);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
      assert.deepStrictEqual(names, ['codegraph-index.log.2']);
    });
  });

  it.effect('gives a claim up, removing its log and starting nothing, when a newer generation exists by then', () => {
    return Effect.gen(function* () {
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log.3': 'Indexing\n',
      });

      const started = yield* startIndexBuild(bin, root, secondBuild(log));
      const logs = yield* logsIn(folder);

      assert.isFalse(started);
      assert.deepStrictEqual(logs, ['codegraph-index.log.3: Indexing\n']);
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
      const fileSystem = yield* FileSystem.FileSystem;
      const { bin, folder, log, root } = yield* checkout();
      yield* writeFiles(folder, {
        'codegraph-index.log': 'Indexing\n',
      });

      const started = yield* startIndexBuild(bin, root, firstBuild(log)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, printingSpawner('')));
      const names = yield* fileSystem.readDirectory(folder);

      assert.isTrue(started);
      assert.deepStrictEqual(names, ['codegraph-index.log.1']);
    });
  });
});
