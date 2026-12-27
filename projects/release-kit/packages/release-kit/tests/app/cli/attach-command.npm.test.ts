import { assert, layer } from '@effect/vitest';
import { printedText } from '@microeinhundert/test-kit';
import { Effect, Exit, Ref } from 'effect';
import { TestConsole } from 'effect/testing';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, HANDMADE_NAME, TWO_HANDMADE_CONFIG } from '#tests/helpers/attach-scenario.ts';
import { cutOffAfter, uncut } from '#tests/helpers/release-scenario.ts';
import { approveStep, attachStep, besideNpm, NPM_AND_PERSON, runStep, sharedProject, WRITES_BEFORE_DEPLOY } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * All that the case's commands printed so far.
 */
const printed = Effect.map(TestConsole.logLines, printedText);

// A test console per case, so each reads only what its own commands printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit attach, a version npm releases as well', (it) => {
  it.effect('says that the release waits for the approval on npm, with the command, and starts nothing', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);

      const exit = yield* attachStep(place);

      const text = yield* printed;
      const { dispatches } = yield* Ref.get(place.world.state);
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.include(text, `Every file is attached. The release waits for npm to publish the version: approve it with \`npx release-kit approve --config ${place.configFile} @acme/widgets@1.3.0\`, and the run that starts publishes the release.`);
      assert.notInclude(text, 'rerun it');
      assert.deepStrictEqual(dispatches, []);
    });
  });

  it.effect('says to rerun the run that tagged the version, where that ended before its deploy job', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* cutOffAfter(place.world, WRITES_BEFORE_DEPLOY);
      yield* runStep('run-1')(place);
      yield* uncut(place.world);

      const exit = yield* attachStep(place);

      const text = yield* printed;
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.include(text, 'The release waits for npm to publish the version: approve it with');
      assert.include(
        text,
        'The run that tagged widgets@1.3.0 has not recorded the Deployment of its files yet: where that run has ended, rerun it. GitHub reruns no run older than 30 days: release a new version then, and give this one up where that is still possible.',
      );
    });
  });

  it.effect.each([
    {
      approved: false,
      hint: 'or give the version up on npm as well with `npx release-kit reject --config',
      title: 'on npm too, before the approval',
    },
    {
      approved: true,
      hint: 'npm has published the version, so it can no longer be given up.',
      title: 'no more, after it',
    },
  ])('says of a version that lacks another file how it is given up: $title', ({ approved, hint }) => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(besideNpm(TWO_HANDMADE_CONFIG));
      yield* runStep('run-1')(place);

      if (approved) {
        yield* approveStep(place);
      }

      const exit = yield* attach(
        {
          configFile: place.configFile,
          world: place.world,
        },
        ['--file', HANDMADE_NAME],
      );

      const text = yield* printed;
      assert.isTrue(Exit.isSuccess(exit), refusalText(exit));
      assert.include(text, 'The release still waits for 1 file: manual.pdf.');
      assert.include(text, hint);
    });
  });
});
