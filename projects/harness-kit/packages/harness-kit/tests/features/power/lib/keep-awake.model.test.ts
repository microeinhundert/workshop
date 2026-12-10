import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/power/lib).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the kit's design explores about 120 000 states in a few seconds, longer while
 * other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The exit code and output of `everystate` on the keep-awake model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'KeepAwake.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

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
