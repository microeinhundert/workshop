import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Record } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { releaseJob } from '#src/features/steps/lib/release-job.ts';
import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { REJECTING } from '#tests/helpers/files-plan-rows.ts';
import { descriptionsOf, writesDuring } from '#tests/helpers/files-run.ts';
import { factsOf, PUSH_TO_MAIN, summaryOf } from '#tests/helpers/release-scenario.ts';
import { approveStep, attachStep, cutAndAgain, freeOnNpm, NPM_AND_PERSON, rejectStep, runStep, type SharedPlace, sharedProject, shownShared } from '#tests/helpers/shared-release.ts';
import { staleOnce } from '#tests/helpers/stale-reads.ts';
import { inJob, SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The writes of a rejection of a version whose files wait: npm's Deployment and the files' closed, the draft deleted;
 * `release-kit reject` frees the version on npm first.
 */
const REJECTION_WRITES = 3;

/**
 * What the world shows of a rejected version, both of its Deployments closed.
 */
const REJECTED = {
  deployments: ['files 1.3.0 in widgets/prod: failure < pending', 'package 1.3.0 in widgets/prod: failure < pending'],
  latest: null,
  npm: null,
  releases: [],
};

/**
 * A manual run whose `reject` input names the version.
 */
const recordStep = ({ configFile, world }: SharedPlace) => {
  return workflowRunOn(REJECTING)(world, configFile, 'reject-1');
};

/**
 * A version staged on npm whose draft has the file of a person too.
 */
const attachedVersion = Effect.gen(function* () {
  const place = yield* sharedProject(NPM_AND_PERSON);
  yield* runStep('run-1')(place);
  yield* attachStep(place);

  return place;
});

layer(SCENARIO_SERVICES)('Rejection of a version npm and files share', (it) => {
  it.effect('takes one write on npm and three on GitHub', () => {
    return Effect.gen(function* () {
      const place = yield* attachedVersion;

      const writes = yield* writesDuring(place.world, rejectStep(place));

      assert.strictEqual(writes, REJECTION_WRITES + 1);
    });
  });

  it.effect.each(Array.range(1, REJECTION_WRITES + 1))('gives up npm’s version and its files, though `reject` is cut off after write %i and a run follows', (write) => {
    return Effect.gen(function* () {
      const place = yield* attachedVersion;

      const { cut } = yield* cutAndAgain(place, rejectStep, write);
      const recorded = yield* recordStep(place);
      const later = yield* runStep('run-2')(place);

      const shown = yield* shownShared(place);
      const descriptions = yield* descriptionsOf(place.world);
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(recorded), Exit.isSuccess(later)], [true, true, true]);
      assert.deepStrictEqual(shown, REJECTED);
      assert.deepStrictEqual(
        Array.filter(descriptions, (description) => {
          return description === REJECTION_MARKER;
        }),
        [REJECTION_MARKER, REJECTION_MARKER],
      );
    });
  });

  it.effect.each(Array.range(1, REJECTION_WRITES))('records npm’s rejection for the files as well, though its manual run is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const place = yield* attachedVersion;
      yield* freeOnNpm(place);

      const { again, cut } = yield* cutAndAgain(place, recordStep, write);

      const shown = yield* shownShared(place);
      const later = yield* writesDuring(place.world, runStep('run-2')(place));
      assert.deepStrictEqual([Exit.hasInterrupts(cut), Exit.isSuccess(again)], [true, true]);
      assert.deepStrictEqual(shown, REJECTED);
      assert.strictEqual(later, 0);
    });
  });

  it.effect('has any run clear what a `reject` that was cut off after it recorded the rejection left', () => {
    return Effect.gen(function* () {
      const place = yield* attachedVersion;
      yield* cutAndAgain(place, rejectStep, 2);

      const exit = yield* runStep('run-2')(place);

      const shown = yield* shownShared(place);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown, REJECTED);
    });
  });

  it.effect.each([
    {
      reject: rejectStep,
      title: '`release-kit reject`',
    },
    {
      reject: recordStep,
      title: 'a manual run’s `reject` input',
    },
  ])('refuses to give up a version npm has published, whose files still wait: $title', ({ reject }) => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* approveStep(place);
      const before = yield* shownShared(place);

      const exit = yield* reject(place);

      const after = yield* shownShared(place);
      assert.include(refusalText(exit), '@acme/widgets 1.3.0');
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('says in the manual run’s summary that the draft is deleted once, whichever target it was of', () => {
    return Effect.gen(function* () {
      const place = yield* attachedVersion;
      yield* freeOnNpm(place);

      yield* recordStep(place);

      const summary = yield* summaryOf(place.world, 'reject-1');
      assert.include(summary, '- @acme/widgets 1.3.0: rejected; the draft GitHub Release left on widgets@1.3.0 is deleted, the tag kept.');
      assert.notInclude(summary, 'given up');
    });
  });

  it.effect('neither tags nor drafts the files of a version npm freed while the release job was on its way', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* freeOnNpm(place);
      // The plan reads the tag before the run in flight wrote it, the probe after: the plan still releases the version.
      const tag = yield* staleOnce(fakeGitHub(place.world).tag);

      const exit = yield* releaseJob(
        {
          configFlag: place.configFile,
          event: PUSH_TO_MAIN,
        },
        [],
      ).pipe(
        inJob(place.world, 'run-2', {
          github: {
            tag,
          },
        }),
        Effect.exit,
      );

      const { releases, tags } = yield* factsOf(place.world);
      assert.deepStrictEqual(Array.fromOption(failureTag(exit)), []);
      assert.deepStrictEqual(releases, []);
      assert.deepStrictEqual(Record.keys(tags), ['widgets@1.3.0']);
    });
  });
});
