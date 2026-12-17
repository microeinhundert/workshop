import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Ref, Struct } from 'effect';

import { withStatus } from '#src/features/observe/model/deployments.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import type { Deployment, DeploymentStatus, GitHubRelease } from '#src/shared/model/github-records.ts';
import { failureTag, registryStatus, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { approveOnNpm, checkoutVersion, factsOf, REJECTED_DEPLOYMENT, rejectOnNpm, summaryOf, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The commit `main` moves to with `@acme/widgets` 1.4.0.
 */
const NEXT_COMMIT = 'c0ffee0000000000000000000000000000000002';

/**
 * A manual run of the release workflow on `main` whose `reject` input names `@acme/widgets` 1.3.0.
 */
const REJECTING = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  reject: {
    version: '1.3.0',
    workspace: '@acme/widgets',
  },
});

/**
 * A run of the workflow for {@link REJECTING}.
 */
const rejectingRun = workflowRunOn(REJECTING);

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
 * A version whose Deployment was closed without a rejection: the states of the statuses added to it, oldest first, and
 * what the refusal of its rejection says.
 */
interface ClosedVersion {
  readonly message: string;
  readonly states: readonly DeploymentStatus['state'][];
}

/**
 * The world with a status of each state added in turn to each of its Deployments, without a rejection's marker.
 */
const closingDeployments = (states: ClosedVersion['states']) => {
  return (world: World): World => {
    return Struct.assign(world, {
      deployments: Array.map(world.deployments, (deployment) => {
        return Array.reduce(states, deployment, (closing, state) => {
          return withStatus(closing, {
            description: 'Closed by hand.',
            state,
          });
        });
      }),
    });
  };
};

/**
 * The newest status of each Deployment, by its state and description.
 */
const newestStatuses = (deployments: readonly Deployment[]) => {
  return Array.map(deployments, (deployment) => {
    return Option.map(Array.head(deployment.statuses), Struct.pick(['description', 'state']));
  });
};

layer(SCENARIO_SERVICES)('Release stages: rejection input', (it) => {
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
      assert.include(summary, '- @acme/widgets 1.3.0: rejected; the draft GitHub Release left on widgets@1.3.0 is deleted, the tag kept.');
      assert.deepStrictEqual(status, Option.none());
    });
  });

  it.effect('says in its summary that it recorded the rejection where the version has no draft left to delete', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* rejectOnNpm(world, '1.3.0');
      yield* Ref.update(world.state, (state): World => {
        return Struct.assign(state, {
          releases: [],
        });
      });

      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const summary = yield* summaryOf(world, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(summary, '## Deployments of widgets\n\n- @acme/widgets 1.3.0: its rejection on npmjs.com is recorded, so it is never staged again.');
      assert.notInclude(summary, 'the draft GitHub Release left on widgets@1.3.0 is deleted');
    });
  });

  it.effect('records the rejection of a version npm freed before it was tagged, staging nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const recorded = yield* factsOf(world);
      yield* workflowRun(world, configFile, 'run-3');
      const status = yield* registryStatus(world);
      const after = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(newestStatuses(recorded.deployments), [
        Option.some({
          description: REJECTION_MARKER,
          state: 'failure',
        }),
      ]);
      assert.deepStrictEqual(recorded.registry, {});
      assert.deepStrictEqual(recorded.tags, {});
      assert.deepStrictEqual(status, Option.none());
      assert.deepStrictEqual(after.releases, []);
    });
  });

  it.effect('records a rejection in the run that releases a newer version, whose release job may write no Deployment', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* rejectOnNpm(world, '1.3.0');
      yield* checkoutVersion(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });

      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(
        Array.map(facts.deployments, (deployment) => {
          return [deployment.payload.version, deployment.statuses[0]?.description];
        }),
        [
          ['1.3.0', REJECTION_MARKER],
          ['1.4.0', 'Awaiting approval on npm.'],
        ],
      );
      assert.deepStrictEqual(Array.map(facts.releases, Struct.get('tag')), ['widgets@1.4.0']);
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

  it.effect.each<ClosedVersion>([
    {
      message: '@acme/widgets 1.3.0 was released into prod, which no rejection undoes.',
      states: ['success'],
    },
    {
      message: '@acme/widgets 1.3.0 was released into prod, which no rejection undoes.',
      states: ['success', 'inactive'],
    },
    {
      message: '@acme/widgets 1.3.0 was superseded in prod by a newer release, so no rejection of it is recorded.',
      states: ['inactive'],
    },
    {
      message: 'The Deployment of @acme/widgets 1.3.0 to prod ended in an error, so it takes no rejection.',
      states: ['error'],
    },
  ])('refuses a version the registry lacks whose Deployment went on to $states, saying why and keeping the Deployment', ({ message, states }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* rejectOnNpm(world, '1.3.0');
      yield* Ref.update(world.state, closingDeployments(states));

      const before = yield* factsOf(world);
      const exit = yield* rejectingRun(world, configFile, 'run-2');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('message')), Option.some(message));
      assert.deepStrictEqual(after.deployments, before.deployments);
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
