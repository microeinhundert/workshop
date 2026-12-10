import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/codegraph/model).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; each explores a few hundred to a thousand states in about a second at most, longer
 * while other suites run beside it. It limits each test, as the third argument of `it.effect`; a `timeout` of the
 * `layer` block would limit only building and releasing the layer.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * The exit code and output of `everystate` on the lock model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'CodeGraphLock.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('CodeGraphLock', (it) => {
  it.effect(
    'two hook runs that both saw a stale lock gone can unlock the live lock of the first (#1498)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockPlain.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'reading the lock again right before the unlock narrows the window but does not close it',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockReread.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'with the MCP server in the model, the second unlock can still hit a live lock, among runs alone',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockPlainServer.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
        assert.notInclude(run.stdout, '<ServerTake');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'the MCP server takes the lock file the first unlock just removed, so the second unlock removes the server’s live lock',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockPlainServerLock.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ServerLockKept is violated');
        assert.include(run.stdout, '<ServerTake');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a mutex held by a run from its read to the end of its sync keeps the unlocks of three runs off a live lock while no server takes the lock',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockMutex.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'the mutex does not keep the unlock off a live lock once the MCP server takes the lock: a run reads a holder that is gone when it checks, and the server takes the lock before the unlock',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('CodeGraphLockMutexServer.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant NoLiveLockRemoved is violated');
        assert.include(run.stdout, '<ServerTake');
      });
    },
    CHECK_TIMEOUT,
  );
});
