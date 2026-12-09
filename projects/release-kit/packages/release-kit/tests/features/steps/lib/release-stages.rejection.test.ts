import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Struct } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import { failureTag, registryStatus, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import { makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { approveOnNpm, factsOf, REJECTED_DEPLOYMENT, rejectOnNpm, summaryOf, widgetsRepository, workflowRun, workflowRunOn } from '#tests/helpers/release-scenario.ts';

/**
 * A manual run of the release workflow on `main` whose `reject` input names `@acme/widgets` 1.3.0.
 */
const rejectingRun = workflowRunOn(
  ReleaseEventSchema.cases.dispatch.make({
    branch: 'main',
    reject: {
      version: '1.3.0',
      workspace: '@acme/widgets',
    },
  }),
);

/**
 * The draft GitHub Release of `@acme/widgets` 1.3.0 a run in flight made after the version's rejection was recorded.
 */
const LEFT_DRAFT: GitHubRelease = {
  assets: [],
  body: '',
  draft: true,
  id: 3,
  name: 'widgets@1.3.0',
  prerelease: false,
  tag: 'widgets@1.3.0',
};

/**
 * A version the registry still holds, which a manual run's `reject` input refuses: how npm holds it.
 */
interface HeldVersion {
  readonly approved: boolean;
  readonly title: string;
}

/**
 * The newest status of each Deployment, by its state and description.
 */
const newestStatuses = (deployments: readonly Deployment[]) => {
  return Array.map(deployments, (deployment) => {
    return Option.map(Array.head(deployment.statuses), Struct.pick(['description', 'state']));
  });
};

layer(NodeServices.layer)('Release stages: rejection input', (it) => {
  it.effect('records a rejection made on npmjs.com, deletes the draft and keeps the tag, and the version is never staged again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* rejectOnNpm(world, '1.3.0');

      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const recorded = yield* factsOf(world);
      const summary = yield* summaryOf(world, 'run-2');
      yield* workflowRun(world, configFile, 'run-3');
      const status = yield* registryStatus(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(newestStatuses(recorded.deployments), [
        Option.some({
          description: REJECTION_MARKER,
          state: 'failure',
        }),
      ]);
      assert.deepStrictEqual(recorded.releases, []);
      assert.isTrue(Record.has(recorded.tags, 'widgets@1.3.0'));
      assert.include(summary, '- @acme/widgets 1.3.0 was rejected, so it is never staged again.');
      assert.deepStrictEqual(status, Option.none());
    });
  });

  it.effect('deletes a draft a run in flight left on a version after its rejection was recorded, keeping the tag', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');

      const world = yield* makeWorld((empty) => {
        return Struct.assign(empty, {
          deployments: [REJECTED_DEPLOYMENT],
          releases: [LEFT_DRAFT],
          tags: {
            'widgets@1.3.0': RELEASED_COMMIT,
          },
        });
      });

      const exit = yield* workflowRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);
      const status = yield* registryStatus(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(facts.releases, []);
      assert.deepStrictEqual(facts.tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
      assert.deepStrictEqual(status, Option.none());
    });
  });

  it.effect.each<HeldVersion>([
    {
      approved: false,
      title: 'staged',
    },
    {
      approved: true,
      title: 'published',
    },
  ])('refuses a version the registry holds $title, recording nothing', ({ approved }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();

      if (approved) {
        yield* approveOnNpm(world, '1.3.0');
      }

      const before = yield* factsOf(world);
      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(after.deployments, before.deployments);
      assert.deepStrictEqual(after.releases, before.releases);
    });
  });
});
