import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take; the kit's design explores about 120
 * 000 states in a few seconds, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The check of the keep-awake model with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/KeepAwake.tla');

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('KeepAwake', (it) => {
  it.effect(
    'every reachable state of the kit’s design keeps the keep-awake promises',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('KeepAwake.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a release that trusts the command line alone kills another session’s keep-awake process',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('KeepAwakeCommand.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant SafeRelease is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a prompt that starts without releasing stacks keep-awake processes',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('KeepAwakeStack.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoStacking is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a stop check that re-arms beside the release leaves the continued turn without a keep-awake process',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('KeepAwakeParallel.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant AwakeWhileWorking is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
