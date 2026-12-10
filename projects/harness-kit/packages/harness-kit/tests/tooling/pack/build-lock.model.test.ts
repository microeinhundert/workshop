import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/tooling/pack).
 */
const MODELS = ['..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take; the fixed protocol explores about 690 000 distinct states in a few seconds, longer
 * while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.toMillis(Duration.seconds(120));

/**
 * The exit code and output of `everystate` on the given model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (model: string, configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, model)], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

layer(NodeServices.layer)('The build lock model', (it) => {
  it.effect(
    'every reachable state of the fixed protocol keeps one swap at a time, by the process the lock names',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLock.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'where the socket mutex is not available the fallback keeps them too, as long as the break’s second look and move are one step (the accepted assumption)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockNoSocket.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a run that lives always ends under weak fairness: no lock, guard or wait leaks for ever',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockLive.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'the protocol of commit 5034ca6d0 runs two swaps at once: a take-over moves the fresh lock of another run (finding A)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockCurrent.tla', 'BuildLockCurrent.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'the age rule of that protocol takes the lock of a run that is building (finding C)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLockCurrent.tla', 'BuildLockCurrentAge.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'without the guard a take-over judged before a build adopted its parent’s lock moves it (the guard is needed)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockNoGuard.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a build that keeps its killed parent’s record is taken over under its own swap (finding E)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockNoAdopt.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'the age rule on a live run’s lock breaks the fixed protocol as well (finding C)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockAgeLive.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Mutex is violated');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a guard broken by its age alone is taken from a holder that stalls: two swaps run at once (finding 1.1 of the audit of 8e040831d)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockStall.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a break that removes the guard it looked at, without a second look, removes the guard of a run that took it in between (finding 2.1)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockBreakRace.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'without the socket mutex the residual holds the model to its word: a break stopped between its second look and its move displaces a live holder',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockBreakGap.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'one run that never binds the socket beside runs that do keeps the residual: its break is excluded by none of them and displaces a live holder',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockMixedSocket.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.match(run.stdout, /Invariant (Mutex|SwapperOwnsLock) is violated/u);
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a build that never got the guard and takes a lock of its own waits for the lock its parent holds, for ever (finding 2.3)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('BuildLock.tla', 'BuildLockFallbackLive.cfg');

        assert.strictEqual(run.exitCode, 13, run.stdout);
        assert.include(run.stdout, 'Temporal properties were violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
