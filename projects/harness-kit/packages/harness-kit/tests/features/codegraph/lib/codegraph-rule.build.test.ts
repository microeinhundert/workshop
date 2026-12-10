import { assert, layer } from '@effect/vitest';
import { hangingSpawner, recordingStandIn, signalledSpawner, unspawnableSpawner } from '@microeinhundert/test-kit/shared/lib/scripted-processes.ts';
import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Duration, Effect, Fiber, FileSystem, Function, Path, Schedule } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { BUILD_IDLE_LIMIT } from '#src/features/codegraph/model/codegraph-build.ts';
import { awaitEndedBuildLog, awaitRecordedBuilds, recordedArguments, releaseBuild, unindexedCheckout } from '#tests/helpers/fake-codegraph.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy with its default options at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(CODEGRAPH_CONSTRUCTOR, cwd, {});
};

/**
 * How long after a build's log last changed a session start runs in the tests that let a build go stale: past the
 * idle limit.
 */
const STALE = Duration.sum(BUILD_IDLE_LIMIT, Duration.minutes(1));

/**
 * The log of the first background build (generation 1) in the git checkout at the given root.
 */
const buildLogIn = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;

  return path.join(root, '.git', 'harness-kit', 'codegraph-index.log.1');
});

/**
 * Waits until the log of a background build exists: looks every 10 milliseconds, for at most 10 seconds.
 */
const awaitLog = (log: string) => {
  return FileSystem.FileSystem.use((fileSystem) => {
    return fileSystem.exists(log);
  }).pipe(
    Effect.filterOrFail(Function.identity),
    Effect.retry(
      Schedule.spaced(Duration.millis(10)).pipe(
        Schedule.upTo({
          duration: Duration.seconds(10),
        }),
      ),
    ),
  );
};

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR in a checkout without an index', (it) => {
  it.effect('starts `codegraph init --yes` in the background in a git checkout without an index, and says so without waiting for it', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);

      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));

      assert.include(context, `CodeGraph has no index of ${root} yet, so harness-kit started \`npx codegraph init --yes\` there in the background, without waiting for it; its output goes to ${log}.`);
      assert.include(context, 'harness-kit: codegraph init ended with exit code 0');
      assert.include(context, 'codegraph_explore');
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('starts the build once: a session start while it runs says it is still building and starts none', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);

      yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      yield* TestClock.withLive(awaitRecordedBuilds(root, 1));
      const again = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));

      assert.include(again, `CodeGraph is still building its index of ${root} in the background, started by an earlier hook call`);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('syncs the index once the background build has written it', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);

      yield* startIn(root);
      yield* releaseBuild(root);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(root));
      const context = yield* startIn(root);
      const recorded = yield* recordedArguments(root);

      assert.include(context, 'its index was synced at session start');
      assert.strictEqual(recorded, `sync ${root}`);
    });
  });

  it.effect('says how to build the index by hand when the background build failed, and starts no other', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(1);
      const log = yield* buildLogIn(root);

      yield* startIn(root);
      yield* releaseBuild(root);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(root));
      yield* fileSystem.remove(path.join(root, '.codegraph'), {
        recursive: true,
      });
      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));

      assert.include(
        context,
        `CodeGraph could not sync its index of ${root} at session start (the background \`codegraph init --yes\` exited with code 1 and left no index; its output is in ${log}, and a session start or CodeGraph query 15m after it ended builds again)`,
      );
      assert.include(context, '`npx codegraph init --yes`');
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('starts a new build, generation 1, where the log the kit wrote before generations stopped without finishing long ago', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);
      const legacy = path.join(root, '.git', 'harness-kit', 'codegraph-index.log');
      yield* writeFiles(root, {
        '.git/harness-kit/codegraph-index.log': 'Indexing\n',
      });
      yield* fileSystem.utimes(legacy, 0, 0);
      yield* TestClock.adjust(STALE);

      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));
      const kept = yield* fileSystem.exists(legacy);

      assert.include(context, `CodeGraph has no index of ${root} yet, so harness-kit started \`npx codegraph init --yes\` there in the background, without waiting for it; its output goes to ${log}.`);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
      assert.isFalse(kept);
    });
  });

  it.effect('starts a new build once a failed one ended longer ago than the idle limit', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(1);
      const log = yield* buildLogIn(root);

      yield* startIn(root);
      yield* releaseBuild(root);
      // Live clock: the build runs in a real process, which ends on real time, never on the test clock.
      yield* TestClock.withLive(awaitEndedBuildLog(root));
      yield* fileSystem.remove(path.join(root, '.codegraph'), {
        recursive: true,
      });
      yield* fileSystem.utimes(log, 0, 0);
      yield* TestClock.adjust(STALE);
      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 2));

      assert.include(context, `CodeGraph has no index of ${root} yet, so harness-kit started \`npx codegraph init --yes\` there in the background, without waiting for it; its output goes to ${path.join(root, '.git', 'harness-kit', 'codegraph-index.log.2')}.`);
      assert.deepStrictEqual(builds, [`init --yes ${root}`, `init --yes ${root}`]);
    });
  });

  it.effect('starts a build at the next session start where the build’s process could not be started', () => {
    return Effect.gen(function* () {
      const root = yield* unindexedCheckout(0);

      const failed = yield* startIn(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, unspawnableSpawner));
      const context = yield* startIn(root);
      // Live clock: the build runs in a real process, which records itself on real time, never on the test clock.
      const builds = yield* TestClock.withLive(awaitRecordedBuilds(root, 1));

      assert.include(failed, `CodeGraph could not sync its index of ${root} at session start`);
      assert.include(context, `CodeGraph has no index of ${root} yet, so harness-kit started`);
      assert.deepStrictEqual(builds, [`init --yes ${root}`]);
    });
  });

  it.effect('reads a build whose start a signal ended as running, and builds the next generation once its log is stale', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);

      const failed = yield* startIn(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, signalledSpawner));
      const again = yield* startIn(root);
      yield* fileSystem.utimes(log, 0, 0);
      yield* TestClock.adjust(STALE);
      const { spawned, spawner } = yield* recordingStandIn;
      const context = yield* startIn(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
      const commands = yield* spawned;

      assert.include(failed, `CodeGraph could not sync its index of ${root} at session start`);
      assert.include(again, `CodeGraph is still building its index of ${root} in the background`);
      assert.include(context, `its output goes to ${path.join(root, '.git', 'harness-kit', 'codegraph-index.log.2')}.`);
      assert.strictEqual(commands.length, 1);
      assert.include(commands[0], `init --yes ${root}`);
    });
  });

  it.effect('reads a build whose start was interrupted at the deadline as running, and builds the next generation once its log is stale', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unindexedCheckout(0);
      const log = yield* buildLogIn(root);

      const session = yield* forkUntilSleeping(
        sessionStartContext(CODEGRAPH_CONSTRUCTOR, root, {
          deadlineMillis: 300,
        }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, hangingSpawner)),
        Duration.millis(300),
      );

      // Live clock: the start writes its log through the real file system, on real time.
      yield* TestClock.withLive(awaitLog(log));
      yield* TestClock.adjust(Duration.millis(300));
      const interrupted = yield* Fiber.join(session);
      const again = yield* startIn(root);
      yield* fileSystem.utimes(log, 0, 0);
      yield* TestClock.adjust(STALE);
      const { spawned, spawner } = yield* recordingStandIn;
      const context = yield* startIn(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
      const commands = yield* spawned;

      assert.include(interrupted, 'the check took longer than 300ms');
      assert.include(again, `CodeGraph is still building its index of ${root} in the background`);
      assert.include(context, `its output goes to ${path.join(root, '.git', 'harness-kit', 'codegraph-index.log.2')}.`);
      assert.strictEqual(commands.length, 1);
      assert.include(commands[0], `init --yes ${root}`);
    });
  });
});
