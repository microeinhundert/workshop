import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take; each explores a few hundred states in well under a second.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * The check of the stop model with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/StopOncePerState.tla');

layer(NodeServices.layer)('StopOncePerState', (it) => {
  it.effect(
    'every reachable state of the kit’s design keeps both promises',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('StopOncePerState.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'trusting stop_hook_active swallows a check’s objection after another check blocked',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('StopOncePerStateFlag.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant EveryObjectionShown is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a check without a guard blocks an idle agent forever',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('StopOncePerStateNoGuard.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoEndlessLoop is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
