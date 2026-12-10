import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/gate/lib).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the kit's design explores about 60 000 states in a few seconds, longer while other
 * suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The exit code and output of `everystate` on the gate lock model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'GateLock.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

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
