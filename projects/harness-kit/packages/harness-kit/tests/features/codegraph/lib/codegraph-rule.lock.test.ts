import { assert, layer } from '@effect/vitest';
import { structuredLogs } from '@microeinhundert/test-kit/features/logs/lib/structured-logs.ts';
import { Array, Effect, FileSystem, Layer, Option, Path, Schema, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { LOCK_FILE, lockedCodeGraphRoot, lockedCodeGraphRootUnlockEnding, RECORDED_UNLOCK, recordedArguments, unreadableLockCodeGraphRoot } from '#tests/helpers/fake-codegraph.ts';
import { shellLessSpawner } from '#tests/helpers/scripted-spawner.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(CODEGRAPH_CONSTRUCTOR, cwd, {});
};

/**
 * A warning line of the structured test logger, with the failure it annotates as `problem`.
 */
const WarningLog = Schema.Struct({
  annotations: Schema.Struct({
    problem: Schema.String,
    root: Schema.String,
  }),
  message: Schema.Literals(['codegraph_lock_read_failed', 'codegraph_unlock_failed']),
});

/**
 * Decodes the lines the structured test logger printed as warning lines.
 */
const decodeWarningLogs = Schema.decodeUnknownEffect(Schema.Array(WarningLog));

// A test console per case, so each reads only what its own run printed.
layer(Layer.merge(SESSION_STATE_LAYER, structuredLogs), {
  buildPerTest: true,
})('CODEGRAPH_CONSTRUCTOR with a lock on the index', (it) => {
  it.effect('clears a lock whose process is gone with codegraph unlock and syncs', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('2147483646|');

      const context = yield* startIn(root);

      const recorded = yield* recordedArguments(root);
      const unlocked = yield* fileSystem.readFileString(path.join(root, RECORDED_UNLOCK));
      const locked = yield* fileSystem.exists(path.join(root, LOCK_FILE));
      assert.include(context, 'its index was synced at session start');
      assert.strictEqual(recorded, `sync ${root}`);
      assert.strictEqual(String.trim(unlocked), `unlock ${root}`);
      assert.isFalse(locked);
    });
  });

  it.effect('tells the agent a lock whose process lives belongs to it, without advising codegraph unlock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      // Process 1 always lives.
      const root = yield* lockedCodeGraphRoot('1|');

      const context = yield* startIn(root);

      const locked = yield* fileSystem.exists(path.join(root, LOCK_FILE));
      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'locked by a running process (PID 1, most likely the CodeGraph MCP server');
      assert.include(context, 'at the next session start');
      assert.notInclude(context, 'unlock');
      assert.notInclude(context, 'codegraph.lock');
      assert.isTrue(locked);
      assert.isFalse(unlocked);
    });
  });

  it.effect('counts a lock as cleared only when codegraph unlock exits with 0', () => {
    return Effect.gen(function* () {
      const root = yield* lockedCodeGraphRoot('2147483646|', 1);

      const context = yield* startIn(root);

      assert.include(context, 'could not sync its index');
      assert.include(context, 'CodeGraph database is locked by another process (PID 2147483646)');
      assert.notInclude(context, 'its index was synced at session start');
    });
  });

  it.effect('names the live holder, without advising codegraph unlock, when the retried sync is turned away by a live process', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      // The stale lock is cleared; process 1, which always lives, then takes the lock before the retried sync.
      const root = yield* lockedCodeGraphRoot('2147483646|', 0, Option.some('1|'));

      const context = yield* startIn(root);

      const unlocks = yield* fileSystem.readFileString(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'locked by a running process (PID 1, most likely the CodeGraph MCP server');
      assert.notInclude(context, 'unlock');
      assert.strictEqual(String.trim(unlocks), `unlock ${root}`);
    });
  });

  it.effect('unlocks at most once per sync, when the retried sync is turned away by a dead process again', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('2147483646|', 0, Option.some('2147483645|'));

      const context = yield* startIn(root);

      const unlocks = yield* fileSystem.readFileString(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'could not sync its index');
      assert.include(context, 'CodeGraph database is locked by another process (PID 2147483645)');
      assert.notInclude(context, 'locked by a running process');
      assert.deepStrictEqual(String.split(String.trim(unlocks), '\n'), [`unlock ${root}`]);
    });
  });

  it.effect('leaves a lock file that names no process id', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('garbage');

      const context = yield* startIn(root);

      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      assert.include(context, 'could not sync its index');
      assert.isFalse(unlocked);
    });
  });

  it.effect('counts an unlock that cannot be spawned as not removed, logs it and unlocks no second time', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRootUnlockEnding('2147483646|', 'unspawnable');

      const context = yield* startIn(root);

      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeWarningLogs);
      assert.include(context, 'could not sync its index');
      assert.include(context, 'CodeGraph database is locked by another process (PID 2147483646)');
      assert.notInclude(context, 'its index was synced at session start');
      assert.isFalse(unlocked);
      assert.deepStrictEqual(
        Array.map(lines, ({ message }) => {
          return message;
        }),
        ['codegraph_unlock_failed'],
      );
      assert.strictEqual(lines[0]?.annotations.root, root);
    });
  });

  it.effect('counts an unlock that a signal ends as not removed, logs it and unlocks no second time', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRootUnlockEnding('2147483646|', 'signalled');

      const context = yield* startIn(root);

      const unlocks = yield* fileSystem.readFileString(path.join(root, RECORDED_UNLOCK));
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeWarningLogs);
      assert.include(context, 'could not sync its index');
      assert.notInclude(context, 'its index was synced at session start');
      assert.deepStrictEqual(String.split(String.trim(unlocks), '\n'), [`unlock ${root}`]);
      assert.strictEqual(lines[0]?.message, 'codegraph_unlock_failed');
    });
  });

  it.effect('treats a lock file that cannot be read as unknown, logs it and leaves it alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* unreadableLockCodeGraphRoot();

      const context = yield* startIn(root);

      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeWarningLogs);
      assert.include(context, 'could not sync its index');
      assert.notInclude(context, 'locked by a running process');
      assert.notInclude(context, 'lock of a process that is gone remains');
      assert.isFalse(unlocked);
      assert.strictEqual(lines[0]?.message, 'codegraph_lock_read_failed');
      assert.strictEqual(lines[0]?.annotations.root, root);
    });
  });

  it.effect('treats a lock whose process cannot be checked as unknown, logs it and leaves it alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* lockedCodeGraphRoot('2147483646|');
      const spawner = yield* shellLessSpawner;

      const context = yield* startIn(root).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));

      const unlocked = yield* fileSystem.exists(path.join(root, RECORDED_UNLOCK));
      const lines = yield* Effect.flatMap(TestConsole.logLines, decodeWarningLogs);
      assert.include(context, 'could not sync its index');
      assert.notInclude(context, 'locked by a running process');
      assert.notInclude(context, 'lock of a process that is gone remains');
      assert.isFalse(unlocked);
      assert.strictEqual(lines[0]?.message, 'codegraph_lock_read_failed');
      assert.include(lines[0]?.annotations.problem, 'could not run sh');
      assert.strictEqual(lines[0]?.annotations.root, root);
    });
  });

  it.effect('advises codegraph unlock when the lock of a gone process remains after the one unlock', () => {
    return Effect.gen(function* () {
      const root = yield* lockedCodeGraphRoot('2147483646|', 0, Option.some('2147483645|'));

      const context = yield* startIn(root);

      assert.include(context, 'lock of a process that is gone remains');
      assert.include(context, `codegraph unlock ${root}`);
      assert.include(context, `codegraph sync`);
    });
  });

  it.effect('does not advise codegraph unlock when the unlock itself failed', () => {
    return Effect.gen(function* () {
      const root = yield* lockedCodeGraphRoot('2147483646|', 1);

      const context = yield* startIn(root);

      assert.notInclude(context, 'unlock ');
    });
  });
});
