import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option, Ref, Struct } from 'effect';

import { deployJob } from '#src/features/steps/lib/deploy-job.ts';
import { Runner } from '#src/shared/api/runner.ts';
import { GitHubRefused, GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { RunnerWriteFailed } from '#src/shared/model/runner-failures.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import type { FakeWorld } from '#tests/helpers/fake-world.ts';
import { REJECTING } from '#tests/helpers/files-plan-rows.ts';
import { checkoutNext, cutOffProject, deployAlone, FILES_ATTACHED, shownFiles } from '#tests/helpers/files-run.ts';
import { cutOffAfter, summaryOf, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { EVERY_TARGET, inJob, SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';
import { fakeRunner } from '#tests/helpers/world-services.ts';

/**
 * How GitHub answers a write it refuses.
 */
const refusal = () => {
  return GitHubRequestFailed.make({
    fix: 'Rerun the job.',
    message: 'GitHub refused the write.',
    reason: GitHubRefused.make({
      status: 422,
    }),
  });
};

/**
 * 1.3.0 published with both its files.
 */
const FIRST_PUBLISHED = 'published with schema.json, widgets-1.3.0.tar.gz';

/**
 * 1.4.0 published with both its files.
 */
const NEXT_PUBLISHED = 'published with schema.json, widgets-1.4.0.tar.gz';

/**
 * The start of the summary's line of a version the deploy job published.
 */
const releasedLine = (version: string) => {
  return `- @acme/widgets ${version}: released into prod`;
};

/**
 * Moves the checkout on to 1.4.0, whose run is cut off right after the given write.
 */
const cutOffNext = Effect.fnUntraced(function* (world: FakeWorld, configFile: string, write: number) {
  yield* checkoutNext(world, configFile);
  yield* cutOffAfter(world, write);
  yield* workflowRun(world, configFile, 'run-2');
  yield* uncut(world);
});

layer(SCENARIO_SERVICES)('Refusals among the files of one deploy job', (it) => {
  it.effect('publishes the newer version though GitHub refuses the older one, says so, and publishes that in the next run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      yield* cutOffNext(world, configFile, FILES_ATTACHED);
      const { releases } = yield* Ref.get(world.state);
      const older = Option.map(Array.head(releases), Struct.get('id'));

      const refusing = yield* deployAlone(world, configFile, {
        github: {
          publishRelease: (id, publication) => {
            if (Option.contains(older, id)) {
              return refusal();
            }

            return fakeGitHub(world).publishRelease(id, publication);
          },
        },
      });

      const refused = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-1');

      yield* workflowRun(world, configFile, 'run-3');

      const after = yield* shownFiles(world);
      assert.deepStrictEqual(failureTag(refusing), Option.some('GitHubRequestFailed'));
      assert.deepStrictEqual(refused.releases, {
        'widgets@1.3.0': 'draft with schema.json, widgets-1.3.0.tar.gz',
        'widgets@1.4.0': NEXT_PUBLISHED,
      });
      assert.include(summary, releasedLine('1.4.0'));
      assert.notInclude(summary, releasedLine('1.3.0'));
      assert.deepStrictEqual(
        [after.latest, after.releases],
        [
          'widgets@1.4.0',
          {
            'widgets@1.3.0': FIRST_PUBLISHED,
            'widgets@1.4.0': NEXT_PUBLISHED,
          },
        ],
      );
    });
  });

  it.effect('publishes the older version and says so, though the newer one lacks a file and fails the job', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      yield* cutOffNext(world, configFile, FILES_ATTACHED - 1);

      const exit = yield* deployAlone(world, configFile);

      const shown = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-1');
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.deepStrictEqual(shown.releases, {
        'widgets@1.3.0': FIRST_PUBLISHED,
        'widgets@1.4.0': 'draft with schema.json',
      });
      assert.include(summary, releasedLine('1.3.0'));
    });
  });

  it.effect('ends with the refusal where the summary cannot be written either', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);

      const exit = yield* deployJob(
        {
          configFlag: configFile,
          event: REJECTING,
        },
        EVERY_TARGET,
      ).pipe(
        Effect.provideService(
          Runner,
          Runner.of({
            ...fakeRunner(world, 'reject-1'),
            summary: () => {
              return RunnerWriteFailed.make({
                fix: 'Rerun the job.',
                message: 'The summary file is not writable.',
              });
            },
          }),
        ),
        inJob(world, 'reject-1', {
          github: {
            deleteRelease: refusal,
          },
        }),
        Effect.exit,
      );

      assert.deepStrictEqual(failureTag(exit), Option.some('GitHubRequestFailed'));
    });
  });

  it.effect('publishes a version though GitHub refuses to delete the draft of a rejected one, never saying that it is deleted', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      const rejectRun = workflowRunOn(REJECTING);
      yield* cutOffAfter(world, 1);
      yield* rejectRun(world, configFile, 'reject-1');
      yield* uncut(world);
      yield* cutOffNext(world, configFile, FILES_ATTACHED);

      const exit = yield* deployAlone(world, configFile, {
        github: {
          deleteRelease: refusal,
        },
      });

      const shown = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-1');
      assert.deepStrictEqual(failureTag(exit), Option.some('GitHubRequestFailed'));
      assert.strictEqual(shown.releases['widgets@1.4.0'], NEXT_PUBLISHED);
      assert.include(summary, releasedLine('1.4.0'));
      assert.notInclude(summary, 'no draft GitHub Release is left');
    });
  });
});
