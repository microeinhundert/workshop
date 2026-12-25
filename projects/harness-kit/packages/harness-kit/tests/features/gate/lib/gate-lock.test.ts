import { assert, layer } from '@effect/vitest';
import { deadlineAfter } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Exit, FileSystem, Function, Layer, Option, Path } from 'effect';
import { TestConsole } from 'effect/testing';

import { runnerPid } from '#src/features/gate/api/gate-processes.ts';
import { lockOf, openStore, readHolder } from '#src/features/gate/api/gate-store.ts';
import { isRunAlive, withLock } from '#src/features/gate/lib/gate-lock.ts';
import { runGate } from '#src/features/gate/lib/gate-run.ts';
import { RunIdSchema } from '#src/features/gate/model/gate-run-id.ts';
import { DEAD_PID, GATE_SERVICES, inGateStore, locksIn, onlyRunFile, ownGroup, printedLines, shellGate } from '#tests/helpers/gate-runs.ts';

/**
 * A run id of a runner that is gone.
 */
const DEAD_HOLDER = RunIdSchema.make(`holder.20261130T205137123.${DEAD_PID}`);

/**
 * A gate store and a working copy whose lock the given run holds, its command's process group written as given (none:
 * no group file).
 */
const heldBy = Effect.fn('heldBy')(function* (holder: typeof DEAD_HOLDER, group: Option.Option<number>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const store = yield* temporaryDirectory({});

  const copy = yield* temporaryDirectory({
    '.git/HEAD': 'ref: refs/heads/main\n',
  });

  const opened = yield* openStore().pipe(inGateStore(store));
  const lock = yield* lockOf(opened, copy);

  yield* fileSystem.symlink(holder, lock);

  yield* Option.match(group, {
    onNone: Function.constant(Effect.void),
    onSome: (id) => {
      return fileSystem.writeFileString(path.join(opened.runs, `${holder}.group`), `${id}\n`);
    },
  });

  return {
    copy,
    lock,
    store,
  };
});

/**
 * An exclusive run of `true` in the working copy with the given time limit.
 */
const exclusiveRun = (copy: string, store: string, timeout: Duration.Duration) => {
  return runGate(
    shellGate(copy, 'true', {
      exclusive: true,
      timeout,
    }),
  ).pipe(inGateStore(store), Effect.catchTag('CommandExited', Function.constant(Effect.void)));
};

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate lock', (it) => {
  it.effect('a lock whose runner and command group are both dead is cleared and the run passes', () => {
    return Effect.gen(function* () {
      const { copy, store } = yield* heldBy(DEAD_HOLDER, Option.none());

      yield* exclusiveRun(copy, store, Duration.seconds(5));

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const locks = yield* locksIn(store);

      assert.strictEqual(record, 'exited 0\n');
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('a lock whose runner is dead but whose command group still runs is kept', () => {
    return Effect.gen(function* () {
      const group = yield* ownGroup;
      const { copy, lock, store } = yield* heldBy(DEAD_HOLDER, Option.some(group));

      yield* exclusiveRun(copy, store, Duration.seconds(1));

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const holder = yield* readHolder(lock);
      const lines = yield* printedLines;

      assert.strictEqual(record, 'timeout (queued)\n');
      assert.deepStrictEqual(holder, Option.some(DEAD_HOLDER));
      assert.include(lines, `harness-kit gate: test queued behind ${DEAD_HOLDER}`);
    });
  });

  it.effect('a run whose runner lives counts as alive', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const opened = yield* openStore().pipe(inGateStore(store));
      // The runner is this test's own process (its id from a shell it starts, as a gate run reads its own), which lives
      // for the test whatever process group a nested or background shell put it in; the group of the test's process
      // would name a leader that may be gone.
      const runner = yield* runnerPid();
      const alive = yield* isRunAlive(opened, RunIdSchema.make(`holder.20261130T205137123.${runner}`));
      const dead = yield* isRunAlive(opened, DEAD_HOLDER);

      assert.isTrue(alive);
      assert.isFalse(dead);
    });
  });

  it.effect('a waiter waits while another clears a stale lock', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { copy, lock, store } = yield* heldBy(DEAD_HOLDER, Option.none());

      yield* fileSystem.makeDirectory(`${lock}.clearing`);
      yield* exclusiveRun(copy, store, Duration.seconds(1));

      const record = yield* onlyRunFile(store, 'test', '.exit');

      assert.strictEqual(record, 'timeout (queued)\n');
    });
  });

  it.effect('a clearing mutex a dead clearer left behind is broken and the stale lock cleared', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { copy, lock, store } = yield* heldBy(DEAD_HOLDER, Option.none());
      const mutex = `${lock}.clearing`;
      yield* fileSystem.makeDirectory(mutex);
      yield* fileSystem.utimes(mutex, 0, 0);
      yield* exclusiveRun(copy, store, Duration.seconds(5));

      const record = yield* onlyRunFile(store, 'test', '.exit');
      const locks = yield* locksIn(store);

      assert.strictEqual(record, 'exited 0\n');
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('an interruption right after the lock is taken releases it', () => {
    return Effect.gen(function* () {
      const store = yield* temporaryDirectory({});
      const opened = yield* openStore().pipe(inGateStore(store));
      const lock = yield* lockOf(opened, store);
      const deadline = yield* deadlineAfter(Duration.infinity);

      const ended = yield* withLock(
        {
          deadline,
          lock,
          onQueued: Function.constant(Effect.void),
          poll: Duration.millis(50),
          runId: RunIdSchema.make('test.20261130T205137123.1'),
          store: opened,
        },
        Effect.interrupt,
      ).pipe(Effect.exit);

      const locks = yield* locksIn(store);

      assert.isTrue(Exit.hasInterrupts(ended));
      assert.deepStrictEqual(locks, []);
    });
  });
});
