import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@studio/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/codegraph/api).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the kit's design explores about 28 000 states in a second, longer while other
 * suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The exit code and output of `everystate` on the sync lock model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'SyncLock.tla')], {
      cwd: models,
      forceKillAfter: Duration.seconds(1),
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer, {
  timeout: CHECK_TIMEOUT,
})('SyncLock', (it) => {
  it.effect(
    'every reachable state of the kit’s design keeps one live call holding the sync lock',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('SyncLock.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'every reachable state of the build log’s clearing, which asks only whether the log is stale, keeps one live holder',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('SyncLockStaleOnly.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'taking a stale lock over by moving it to a name of its own lets a third call take the lock beside the first',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('SyncLockRename.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Exclusive is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
