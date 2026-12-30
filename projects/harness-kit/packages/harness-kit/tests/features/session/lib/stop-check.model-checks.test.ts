import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/session/lib).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; each explores a few hundred states in well under a second.
 */
const CHECK_TIMEOUT = Duration.seconds(60);

/**
 * The exit code and output of `everystate` on the stop model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'StopOncePerState.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('StopOncePerState', (it) => {
  it.effect('every reachable state of the kit’s design keeps both promises', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('StopOncePerState.cfg');

      assert.strictEqual(run.exitCode, 0, run.stdout);
      assert.include(run.stdout, 'No error has been found');
    });
  });

  it.effect('trusting stop_hook_active swallows a check’s objection after another check blocked', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('StopOncePerStateFlag.cfg');

      assert.strictEqual(run.exitCode, 12, run.stdout);
      assert.include(run.stdout, 'Invariant EveryObjectionShown is violated');
    });
  });

  it.effect('a check without a guard blocks an idle agent forever', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('StopOncePerStateNoGuard.cfg');

      assert.strictEqual(run.exitCode, 12, run.stdout);
      assert.include(run.stdout, 'Invariant NoEndlessLoop is violated');
    });
  });
});
