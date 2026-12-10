import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/codegraph/api).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the kit's design explores about 54 000 states in a second or two, longer while
 * other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The exit code and output of `everystate` on the build generations model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'BuildGenerations.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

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
