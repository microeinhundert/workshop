import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Struct } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { deployJob } from '#src/features/steps/lib/deploy-job.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { cutOffProject, descriptionsOf, FILES_ATTACHED, filesProject, RELEASE_WRITES, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { RETAGGED_CONFIG } from '#tests/helpers/observed-files.ts';
import { cutOffAfter, factsOf, summaryOf, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { EVERY_TARGET, inJob, SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The writes of a rejection where the files are attached and no Deployment exists: the Deployment, its rejection and
 * the draft deleted.
 */
const REJECTION_WRITES = 3;

/**
 * A manual run on `main` whose `reject` input names a version of `@acme/widgets`.
 */
const rejecting = (version: string) => {
  return ReleaseEventSchema.cases.dispatch.make({
    branch: 'main',
    reject: {
      version,
      workspace: '@acme/widgets',
    },
  });
};

layer(SCENARIO_SERVICES)('Rejection of files', (it) => {
  it.effect('takes three writes where the files are attached: the Deployment, its rejection and the draft deleted', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const rejectRun = workflowRunOn(rejecting('1.3.0'));

      const writes = yield* writesDuring(world, rejectRun(world, configFile, 'reject-1'));

      assert.strictEqual(writes, REJECTION_WRITES);
    });
  });

  it.effect.each(Array.range(1, REJECTION_WRITES))('gives the version up for good, though its manual run is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const rejectRun = workflowRunOn(rejecting('1.3.0'));
      yield* cutOffAfter(world, write);
      yield* rejectRun(world, configFile, 'reject-1');
      yield* uncut(world);

      const again = yield* rejectRun(world, configFile, 'reject-1');
      const late = yield* workflowRun(world, configFile, 'run-1');

      const { tags } = yield* factsOf(world);
      const shown = yield* shownFiles(world);
      const descriptions = yield* descriptionsOf(world);
      const summary = yield* summaryOf(world, 'reject-1');
      assert.deepStrictEqual([Exit.isSuccess(again), Exit.isSuccess(late)], [true, true]);
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: failure'],
        latest: null,
        releases: {},
      });
      assert.deepStrictEqual(descriptions, [REJECTION_MARKER]);
      assert.deepStrictEqual(tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
      assert.include(summary, '- @acme/widgets 1.3.0: given up, so its files are never released.');
    });
  });

  it.effect('gives a version up in the lane and under the tag its Deployment names, whatever the configuration says since', () => {
    return Effect.gen(function* () {
      const { world } = yield* cutOffProject(FILES_ATTACHED + 1);
      const changed = yield* filesRepository('1.3.0', RETAGGED_CONFIG);
      const rejectRun = workflowRunOn(rejecting('1.3.0'));

      const exit = yield* rejectRun(world, changed, 'reject-1');

      const { deployments, tags } = yield* factsOf(world);
      const { releases } = yield* shownFiles(world);
      const descriptions = yield* descriptionsOf(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(Array.map(deployments, Struct.get('environment')), ['widgets/prod']);
      assert.deepStrictEqual(descriptions, [REJECTION_MARKER]);
      assert.deepStrictEqual(releases, {});
      assert.deepStrictEqual(Record.keys(tags), ['widgets@1.3.0']);
    });
  });

  it.effect('says in another lane’s job of the target that it recorded nothing, since the version may have moved after the run was planned', () => {
    return Effect.gen(function* () {
      const { world } = yield* cutOffProject(FILES_ATTACHED + 1);
      const changed = yield* filesRepository('1.3.0', RETAGGED_CONFIG);

      yield* deployJob(
        {
          configFlag: changed,
          event: rejecting('1.3.0'),
        },
        {
          lane: Option.some('stable'),
          target: Option.some('@acme/widgets'),
        },
      ).pipe(inJob(world, 'reject-1'));

      const summary = yield* summaryOf(world, 'reject-1');
      const descriptions = yield* descriptionsOf(world);
      assert.strictEqual(summary, '## Deployments of widgets\n\n- @acme/widgets 1.3.0: this job of another lane did not record its rejection, since the version is in prod. Where no job of prod recorded it, start the manual run again.\n');
      assert.deepStrictEqual(descriptions, []);
    });
  });

  it.effect('refuses to give up a version no lane takes, saying so', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      const exit = yield* deployJob(
        {
          configFlag: configFile,
          event: rejecting('2.0.0-beta.1'),
        },
        EVERY_TARGET,
      ).pipe(inJob(world, 'reject-1'), Effect.exit);

      const refusal = Option.map(Exit.findErrorOption(exit), Struct.get('message'));
      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(refusal, Option.some('@acme/widgets 2.0.0-beta.1 is a prerelease, but the target carries no `release` lane named after its pre tag, so it is not released.'));
    });
  });

  it.effect.each([
    {
      cut: RELEASE_WRITES,
      title: 'whose files are released',
      version: '1.3.0',
    },
    {
      cut: RELEASE_WRITES - 1,
      title: 'whose GitHub Release is published, its Deployment still open',
      version: '1.3.0',
    },
    {
      cut: RELEASE_WRITES,
      title: 'no run tagged',
      version: '1.9.0',
    },
  ])('refuses to give up a version $title, writing nothing', ({ cut, version }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(cut);
      const before = yield* factsOf(world);

      const exit = yield* deployJob(
        {
          configFlag: configFile,
          event: rejecting(version),
        },
        EVERY_TARGET,
      ).pipe(inJob(world, 'reject-1'), Effect.exit);

      const after = yield* factsOf(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(after, before);
    });
  });
});
