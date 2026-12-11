import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/claim/api).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The exit code and output of `everystate` on the claim model with the given configuration. The models have states in
 * which no step is left (the clock ran out), so deadlocks are not an error (`-deadlock`).
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-deadlock', '-config', path.join(models, configuration), path.join(models, 'Claim.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('Claim', (it) => {
  it.effect(
    'every reachable state of the claim protocol keeps at most one holder and lets a state write land only while its run holds the task',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('Claim.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a run that holds the task once its claim is posted, without listing the others, breaks soundness',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('ClaimNoList.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Sound is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a run that decides from a listing before every claim of a lower id shows breaks soundness',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('ClaimNoSettle.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Sound is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a holder that writes while its claim is live at all, with no margin, lets a write land after it lost the task',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('ClaimNoMargin.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant SafeWrite is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
