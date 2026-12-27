import { assert, layer } from '@effect/vitest';
import { Effect, Exit } from 'effect';

import { refusalText } from '#tests/helpers/approval-scenario.ts';
import { REJECTING } from '#tests/helpers/files-plan-rows.ts';
import { writesDuring } from '#tests/helpers/files-run.ts';
import { PERSON_CONFIG } from '#tests/helpers/person-files.ts';
import { summaryOf } from '#tests/helpers/release-scenario.ts';
import { attachAtTag, reconfigured, WIDGETS_REMOVED } from '#tests/helpers/removed-files.ts';
import { cutAndAgain, NPM_AND_PERSON, runStep, type SharedPlace, sharedProject, shownShared } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The draft of `@acme/gadgets`, which the Project still releases.
 */
const GADGETS = 'gadgets@2.0.0 draft with acme-gadgets-2.0.0.tgz';

/**
 * 1.3.0 of files alone, its draft lacking the archive a person builds, once `@acme/widgets` left the Project.
 */
const leftBehind = Effect.gen(function* () {
  const place = yield* sharedProject(PERSON_CONFIG);
  yield* runStep('run-1')(place);
  const changed = yield* reconfigured(place, WIDGETS_REMOVED);

  return {
    changed,
    place,
  };
});

/**
 * A manual run whose `reject` input names 1.3.0.
 */
const recordStep = ({ configFile, world }: SharedPlace) => {
  return workflowRunOn(REJECTING)(world, configFile, 'reject-1');
};

layer(SCENARIO_SERVICES)('A version of files whose workspace is removed while it waits', (it) => {
  it.effect('is not published, whatever is attached, and every run says what it lacks and the two ways out', () => {
    return Effect.gen(function* () {
      const { changed, place } = yield* leftBehind;
      yield* runStep('run-2')(changed);
      const lacking = yield* summaryOf(place.world, 'run-2');
      yield* attachAtTag(place, changed);

      yield* runStep('run-3')(changed);

      const complete = yield* summaryOf(place.world, 'run-3');
      const shown = yield* shownShared(place);
      assert.include(
        lacking,
        '- @acme/widgets 1.3.0 is not published: its draft GitHub Release on widgets@1.3.0 lacks widgets-1.3.0.tar.gz, and the configuration has no target of @acme/widgets any more. Put its files target back until the version is released, or give it up with a manual run’s `reject` input `@acme/widgets@1.3.0`.',
      );
      assert.include(complete, '- @acme/widgets 1.3.0 is not published: its draft GitHub Release on widgets@1.3.0 has every file, and the configuration has no target of @acme/widgets any more.');
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 draft with schema.json, widgets-1.3.0.tar.gz', GADGETS]);
      assert.deepStrictEqual(shown.deployments, ['files 1.3.0 in widgets/prod: pending', 'package 2.0.0 in widgets/prod: pending']);
    });
  });

  it.effect('is published once its target is back', () => {
    return Effect.gen(function* () {
      const { changed, place } = yield* leftBehind;
      yield* attachAtTag(place, changed);
      yield* runStep('run-2')(changed);
      const restored = yield* reconfigured(place, PERSON_CONFIG);

      yield* runStep('run-3')(restored);

      const shown = yield* shownShared(restored);
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 published with schema.json, widgets-1.3.0.tar.gz', GADGETS]);
      assert.strictEqual(shown.latest, 'widgets@1.3.0');
    });
  });

  it.effect('is given up by a manual run’s `reject` input, and nothing is said of it any more', () => {
    return Effect.gen(function* () {
      const { changed, place } = yield* leftBehind;
      yield* runStep('run-2')(changed);

      const exit = yield* recordStep(changed);

      const shown = yield* shownShared(place);
      const summary = yield* summaryOf(place.world, 'reject-1');
      const later = yield* writesDuring(place.world, runStep('run-3')(changed));
      const after = yield* summaryOf(place.world, 'run-3');
      assert.isTrue(Exit.isSuccess(exit));
      assert.include(shown.deployments, 'files 1.3.0 in widgets/prod: failure < pending');
      assert.deepStrictEqual(shown.releases, [GADGETS]);
      assert.include(summary, '- @acme/widgets 1.3.0: given up, so its files are never released.');
      assert.strictEqual(later, 0);
      assert.notInclude(after, '@acme/widgets');
    });
  });

  it.effect.each([
    {
      write: 1,
    },
    {
      write: 2,
    },
  ])('is given up the same where that manual run is cut off after write $write and run again', ({ write }) => {
    return Effect.gen(function* () {
      const { changed, place } = yield* leftBehind;
      yield* runStep('run-2')(changed);

      const { again, cut } = yield* cutAndAgain(changed, recordStep, write);

      const shown = yield* shownShared(place);
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(again)], [true, true]);
      assert.include(shown.deployments, 'files 1.3.0 in widgets/prod: failure < pending');
      assert.deepStrictEqual(shown.releases, [GADGETS]);
    });
  });

  it.effect('is not given up while npm may hold it, whose target is removed as well', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      const changed = yield* reconfigured(place, WIDGETS_REMOVED);
      yield* runStep('run-2')(changed);
      const summary = yield* summaryOf(place.world, 'run-2');

      const exit = yield* recordStep(changed);

      const shown = yield* shownShared(place);
      assert.include(summary, 'Put its npm and files targets back until the version is released or rejected on npm.');
      assert.include(refusalText(exit), '@acme/widgets 1.3.0 was staged on npm, whose target is removed as well');
      assert.include(shown.releases, 'widgets@1.3.0 draft with acme-widgets-1.3.0.tgz, schema.json');
      assert.include(shown.deployments, 'files 1.3.0 in widgets/prod: pending');
    });
  });

  it.effect('is refused as unknown where the target went before any run recorded the version', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(PERSON_CONFIG);
      const changed = yield* reconfigured(place, WIDGETS_REMOVED);

      const exit = yield* recordStep(changed);

      assert.include(refusalText(exit), '@acme/widgets 1.3.0 is no version widgets stages');
    });
  });
});
