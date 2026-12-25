import { assert, layer } from '@effect/vitest';
import { deadlineAfter } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Function, Layer, Option } from 'effect';
import { TestConsole } from 'effect/testing';

import { type GateStore, lockOf, openStore } from '#src/features/gate/api/gate-store.ts';
import { type LockWait, withLock } from '#src/features/gate/lib/gate-lock.ts';
import { RunIdSchema } from '#src/features/gate/model/gate-run-id.ts';
import { GATE_SERVICES, inGateStore, locksIn } from '#tests/helpers/gate-runs.ts';

/**
 * How long a waiting run sleeps between tries.
 */
const POLL = Duration.millis(50);

/**
 * A run of the given store that starts waiting for a lock now and gives up after the limit, trying every {@link POLL}.
 */
const lockWait = (store: GateStore, lock: string, limit: Duration.Duration) => {
  return Effect.map(deadlineAfter(limit), (deadline): LockWait => {
    return {
      deadline,
      lock,
      onQueued: Function.constant(Effect.void),
      poll: POLL,
      runId: RunIdSchema.make('test.20261130T205137123.1'),
      store,
    };
  });
};

layer(Layer.merge(GATE_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('Gate lock with an unreadable holder', (it) => {
  it.effect('a lock whose holder cannot be read and that has stood for the stale window is waited on, then cleared', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const store = yield* temporaryDirectory({});
      const opened = yield* openStore().pipe(inGateStore(store));
      const lock = yield* lockOf(opened, store);
      yield* fileSystem.writeFileString(lock, 'not a link');
      yield* fileSystem.utimes(lock, 0, 0);
      const wait = yield* lockWait(opened, lock, Duration.seconds(5));

      const [waited, held] = yield* Effect.timed(withLock(wait, Effect.succeed('ran')));

      const locks = yield* locksIn(store);

      assert.deepStrictEqual(held, Option.some('ran'));
      assert.isTrue(Duration.isGreaterThanOrEqualTo(waited, POLL), Duration.format(waited));
      assert.deepStrictEqual(locks, []);
    });
  });

  it.effect('a lock whose holder cannot be read and that another waiter is clearing is waited on until the deadline', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const store = yield* temporaryDirectory({});
      const opened = yield* openStore().pipe(inGateStore(store));
      const lock = yield* lockOf(opened, store);
      yield* fileSystem.writeFileString(lock, 'not a link');
      yield* fileSystem.makeDirectory(`${lock}.clearing`);
      const wait = yield* lockWait(opened, lock, Duration.millis(300));

      const held = yield* withLock(wait, Effect.succeed('ran')).pipe(Effect.timeout(Duration.seconds(5)));

      assert.deepStrictEqual(held, Option.none());
    });
  });

  it.effect('a fresh lock whose holder cannot be read is kept until the deadline, as a live holder may hold it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const store = yield* temporaryDirectory({});
      const opened = yield* openStore().pipe(inGateStore(store));
      const lock = yield* lockOf(opened, store);
      yield* fileSystem.writeFileString(lock, 'not a link');
      const wait = yield* lockWait(opened, lock, Duration.millis(400));
      const held = yield* withLock(wait, Effect.succeed('ran'));
      const kept = yield* fileSystem.readFileString(lock);

      assert.deepStrictEqual(held, Option.none());
      assert.strictEqual(kept, 'not a link');
    });
  });
});
