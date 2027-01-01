import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take; the protocol explores about 690 000
 * distinct states in a few seconds, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The check of the build lock model with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../tooling/models/BuildLock.tla');

layer(NodeServices.layer)('The build lock model', (it) => {
  it.effect(
    'every reachable state of the protocol keeps one swap at a time, by the process the lock names',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'where the socket mutex is not available the fallback keeps them too, as long as the break’s second look and move are one step (the accepted assumption)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockNoSocket.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a run that lives always ends under weak fairness: no lock, guard or wait leaks for ever',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockLive.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'without the guard a take-over judged before a build adopted its parent’s lock moves it (the guard is needed)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockNoGuard.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a build that keeps its killed parent’s record is taken over under its own swap',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockNoAdopt.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'an age rule on a live run’s lock takes the lock of a run that is building',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockAgeLive.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a guard broken by its age alone is taken from a holder that stalls: two swaps run at once',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockStall.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a break that removes the guard it looked at, without a second look, removes the guard of a run that took it in between',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockBreakRace.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'without the socket mutex the residual holds the model to its word: a break stopped between its second look and its move displaces a live holder',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockBreakGap.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'one run that never binds the socket beside runs that do keeps the residual: its break is excluded by none of them and displaces a live holder',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockMixedSocket.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a build that never got the guard and takes a lock of its own waits for the lock its parent holds, for ever',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockFallbackLive.cfg');

        assert.strictEqual(run.exitCode, 13, run.stdout);
        assert.include(run.stdout, 'Temporal property Progress was violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
