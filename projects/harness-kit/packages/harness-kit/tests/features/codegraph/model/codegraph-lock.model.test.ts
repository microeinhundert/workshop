import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/codegraph/model).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; each explores a few dozen states in well under a second.
 */
const CHECK_TIMEOUT = Duration.seconds(60);

/**
 * The exit code and output of `everystate` on the lock model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'CodeGraphLock.tla')], {
      cwd: models,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('CodeGraphLock', (it) => {
  it.effect('two hook runs that both saw a stale lock gone can unlock the live lock of the first (#1498)', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('CodeGraphLockPlain.cfg');

      assert.strictEqual(run.exitCode, 12, run.stdout);
      assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
    });
  });

  it.effect('reading the lock again right before the unlock narrows the window but does not close it', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('CodeGraphLockReread.cfg');

      assert.strictEqual(run.exitCode, 12, run.stdout);
      assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
    });
  });

  it.effect('the shortest counterexample with the MCP server in the model has no server step: it takes only a lock file that is gone, so the race is among unlocking runs', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('CodeGraphLockPlainServer.cfg');

      assert.strictEqual(run.exitCode, 12, run.stdout);
      assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
      assert.notInclude(run.stdout, '<ServerTake');
    });
  });

  it.effect('a mutex held by a run from its look to the end of its sync keeps every unlock off a live lock', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('CodeGraphLockMutex.cfg');

      assert.strictEqual(run.exitCode, 0, run.stdout);
      assert.include(run.stdout, 'No error has been found');
    });
  });

  it.effect('the mutex keeps its promise with the MCP server taking and releasing the lock too', () => {
    return Effect.gen(function* () {
      const run = yield* modelCheck('CodeGraphLockMutexServer.cfg');

      assert.strictEqual(run.exitCode, 0, run.stdout);
      assert.include(run.stdout, 'No error has been found');
    });
  });
});
