import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Option, Path, String } from 'effect';

import { CODEGRAPH_CONSTRUCTOR } from '#src/features/codegraph/lib/codegraph-constructor.ts';
import { LOCK_FILE, lockedCodeGraphRoot, RECORDED_UNLOCK, recordedArguments } from '#tests/helpers/fake-codegraph.ts';
import { sessionStartContext } from '#tests/helpers/session-start.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * Runs the Policy at a session start in the given folder, and returns the context it adds.
 */
const startIn = (cwd: string) => {
  return sessionStartContext(CODEGRAPH_CONSTRUCTOR, cwd, {});
};

layer(SESSION_STATE_LAYER)('CODEGRAPH_CONSTRUCTOR with a lock on the index', (it) => {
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
});
