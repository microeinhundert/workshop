import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The folder of the TLA+ models, from this test's folder (tests/shared/api).
 */
const MODELS = ['..', '..', '..', 'tooling', 'models'];

/**
 * How long one model check may take: the line's design has about 270 000 states, which take two seconds, longer while
 * other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The exit code and output of `everystate` on the permit line's model with the given configuration.
 */
const modelCheck = Effect.fnUntraced(function* (configuration: string) {
  const path = yield* Path.Path;
  const models = path.join(import.meta.dirname, ...MODELS);

  return yield* runProcess(
    ChildProcess.make('npx', ['--no-install', 'everystate', '-config', path.join(models, configuration), path.join(models, 'PermitLine.tla')], {
      cwd: models,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

// Real processes, which the test clock does not move on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('PermitLine, the model of the permit line', (it) => {
  it.effect.each([
    {
      configuration: 'PermitLine.cfg',
      line: 'a line of one permit',
    },
    {
      configuration: 'PermitLineTwo.cfg',
      line: 'a line of two permits',
    },
  ])(
    'in every state three requests reach on $line, with one kill, one stop and one refused removal, no more run than it has permits, a killed one’s program included, no live request’s file is taken and none of an ended one stays',
    ({ configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'every request that waits gets its turn, though a process ahead of it is killed and its id given to another',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('PermitLineServed.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a request that does not look again once it raised its permit runs beside another that did the same',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('PermitLineNoSecondLook.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Exclusive is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a request that can be stopped while it writes its permit leaves the permit behind',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('PermitLineInterruptible.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Clean is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a line that takes a request for gone once its process is lets another run beside the program that process left',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('PermitLineProcessAlone.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant Exclusive is violated');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a line that judges a process by its id alone lets no request run after a killed one whose id was given on',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('PermitLineIdAlone.cfg');

        assert.strictEqual(run.exitCode, 13, run.stdout);
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
