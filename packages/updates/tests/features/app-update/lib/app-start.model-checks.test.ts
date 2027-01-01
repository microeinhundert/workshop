import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Duration, Effect } from 'effect';

/**
 * How long one model check may take: the largest has about a million states,
 * which take a few seconds, longer while other suites run beside it.
 */
const CHECK_TIMEOUT = Duration.seconds(120);

/**
 * The check of the model of the hand-over with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/HandOver.tla');

// Real processes, which the test clock does not move on.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('HandOver, the model of how a newer app takes the place of the old one', (it) => {
  it.effect.each([
    {
      build: 'works',
      configuration: 'HandOver.cfg',
    },
    {
      build: 'works and may take longer than it is waited for',
      configuration: 'HandOverSlow.cfg',
    },
    {
      build: 'crashes or hangs',
      configuration: 'HandOverFailing.cfg',
    },
  ])(
    'with a new build that $build, five openings by a person, two killed scripts and two power cuts at any step, the old app is there until the new one has confirmed, none that is open is taken away, and none that works is refused',
    ({ configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect.each([
    {
      configuration: 'HandOverOpens.cfg',
      what: 'after a killed script and a power cut, with a new build that works',
    },
    {
      configuration: 'HandOverFailingOpens.cfg',
      what: 'with a new build that crashes or hangs',
    },
    {
      configuration: 'HandOverRefusing.cfg',
      what: 'where the system refuses to move an app, or to move it back, and the new build is not tried again',
    },
  ])(
    'a start ends with an open app $what',
    ({ configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect.each([
    {
      broken: 'Repaired',
      configuration: 'HandOverNoSettle.cfg',
      what: 'a start that repairs nothing leaves a change half done',
    },
    {
      broken: 'Kept',
      configuration: 'HandOverLooseVerdict.cfg',
      what: 'a new build and a script that decide without each other leave no app in the place',
    },
    {
      broken: 'Just',
      configuration: 'HandOverImpatient.cfg',
      what: 'a script that takes a new build it has not seen yet for one that has ended refuses one that works',
    },
    {
      broken: 'Once',
      configuration: 'HandOverTriesAgain.cfg',
      what: 'a record that is as before the change after a refused move has the same move tried again',
    },
  ])(
    '$what',
    ({ broken, configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, `Invariant ${broken} is violated`);
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );

  it.effect(
    'a script that ends no process before it moves back leaves the old app unopened behind a build that hangs',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('HandOverSparesOther.cfg');

        assert.strictEqual(run.exitCode, 13, run.stdout);
      });
    },
    Duration.toMillis(CHECK_TIMEOUT),
  );
});
