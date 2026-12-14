import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/features/generations/api).
 */
const MODELS = ['..', '..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the model has about 10 000 distinct states and is checked in under a second,
 * longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The exit code and output of `everystate` on the generation saves model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'GenerationSaves.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('The generation saves model', (it) => {
  it.effect(
    'every interleaving of two checks, a deletion and an erasure keeps an end final, an erased record gone and the stored original in step with the record',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GenerationSaves.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a save that inserts where no record exists writes the record again after the erasure (the save only updates)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GenerationSavesBuggyUpsert.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ErasedStaysGone is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a save guarded by the tombstone alone lets late progress replace a stored result (the transition table is needed)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('GenerationSavesBuggyUnguarded.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant ReadyIsFinal is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
