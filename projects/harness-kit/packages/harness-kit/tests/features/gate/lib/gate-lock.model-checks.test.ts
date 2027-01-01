import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take; the kit's design explores about 60
 * 000 states in a few seconds, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The check of the gate lock model with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/GateLock.tla');

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('GateLock', (it) => {
  it.effect(
    'every reachable state of the kit’s design keeps one command group running per lock and answers awaits soundly',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GateLock.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a lock that counts as stale once its runner died lets a second command run beside one a killed runner left',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GateLockPidOnly.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Exclusive is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'clearing a stale lock without the mutex and a second look removes a lock a third run just took',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GateLockNoMutex.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Exclusive is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'an await that does not read the record again after the runner died calls a finished run lost',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GateLockAwait.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant SoundAwait is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
