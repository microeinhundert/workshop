import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take; the kit's design explores about 54
 * 000 states in a second or two, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The check of the build generations model with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/BuildGenerations.tla');

layer(NodeServices.layer)('BuildGenerations', (it) => {
  it.effect(
    'every reachable state of the kit’s design runs at most one build, one restart per stale generation',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildGenerations.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a claim that starts its build without listing the generations again runs a second build beside the newest',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildGenerationsNoRecheck.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant OneBuild is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a build that still runs but prints nothing for 15 minutes reads as stale, and the next call builds beside it, as the design accepts',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildGenerationsQuiet.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant OneBuild is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
