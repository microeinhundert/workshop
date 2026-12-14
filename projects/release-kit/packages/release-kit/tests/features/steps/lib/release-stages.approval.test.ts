import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Ref, Struct } from 'effect';

import { withStatus } from '#src/features/observe/model/deployments.ts';
import { makeWorld, RELEASED_COMMIT, type World } from '#tests/helpers/fake-world.ts';
import { approveOnNpm, checkoutVersion, cutOffAfter, factsOf, summaryOf, uncut, WIDGETS_CONFIG, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * The commit a later push to the default branch is on.
 */
const NEXT_COMMIT = 'c0ffee0000000000000000000000000000000002';

/**
 * A world where `@acme/widgets` 1.3.0 was staged by `run-1` and then approved on npm.
 */
const approvedWorld = Effect.fnUntraced(function* (configFile: string) {
  const world = yield* makeWorld();
  yield* workflowRun(world, configFile, 'run-1');
  yield* approveOnNpm(world, '1.3.0');

  return world;
});

/**
 * A state that closed the Deployment of a version before its approval was finished.
 */
interface ClosedDeployment {
  readonly state: 'failure' | 'inactive';
  readonly title: string;
}

/**
 * The world with a status of a closing state added to each of its Deployments, without a rejection's marker.
 */
const closingDeployments = (state: ClosedDeployment['state']) => {
  return (world: World): World => {
    return Struct.assign(world, {
      deployments: Array.map(world.deployments, (deployment) => {
        return withStatus(deployment, {
          description: 'Closed by hand.',
          state,
        });
      }),
    });
  };
};

/**
 * Stages, approves and finishes a version of `@acme/widgets` in a Project that claims GitHub's latest badge, with a
 * `beta` release lane beside `prod` for its prereleases: whether the release became the latest, and each release's
 * draft and prerelease flags.
 */
const approvedClaimingLatest = Effect.fnUntraced(function* (version: string) {
  const configFile = yield* widgetsRepository(version, {
    ...WIDGETS_CONFIG,
    github: {
      latest: true,
    },
    lanes: {
      ...WIDGETS_CONFIG.lanes,
      beta: {
        approval: true,
        source: 'release',
      },
    },
  });

  const world = yield* makeWorld();
  yield* workflowRun(world, configFile, 'run-1');
  yield* approveOnNpm(world, version);
  yield* workflowRun(world, configFile, 'run-2');
  const facts = yield* factsOf(world);

  return {
    latest: Option.isSome(facts.latest),
    releases: Array.map(facts.releases, (release) => {
      return [release.draft, release.prerelease];
    }),
  };
});

layer(SCENARIO_SERVICES)('Release stages: approval', (it) => {
  it.effect('records the staging as a pending Deployment, and the run after the approval publishes the draft and marks it successful', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');
      const staged = yield* factsOf(world);

      yield* approveOnNpm(world, '1.3.0');
      const exit = yield* workflowRun(world, configFile, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(staged.deployments, [
        {
          environment: 'widgets/prod',
          id: 3,
          payload: {
            handle: '@acme/widgets@1.3.0',
            run: 'run-1',
            target: '@acme/widgets',
            version: '1.3.0',
          },
          ref: 'widgets@1.3.0',
          statuses: [
            {
              description: 'Awaiting approval on npm.',
              state: 'pending',
            },
          ],
        },
      ]);
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(
        Array.map(facts.deployments, (deployment) => {
          return Array.map(deployment.statuses, (status) => {
            return status.state;
          });
        }),
        [['success', 'in_progress', 'pending']],
      );
      assert.deepStrictEqual(
        Array.map(facts.releases, (release) => {
          return [release.tag, release.draft, release.prerelease];
        }),
        [['widgets@1.3.0', false, false]],
      );
      assert.deepStrictEqual(facts.latest, Option.none());
      const summary = yield* summaryOf(world, 'run-2');
      assert.include(summary, '- @acme/widgets 1.3.0: approved on npm; its GitHub Release is published and its Deployment to prod succeeded.');
      assert.notInclude(summary, '### Awaiting approval');
    });
  });

  it.effect.each<ClosedDeployment>([
    {
      state: 'inactive',
      title: 'superseded',
    },
    {
      state: 'failure',
      title: 'failed',
    },
  ])('finishes the approval on a new Deployment where the version’s newest one is $title, so the published release has a successful one', ({ state }) => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* approvedWorld(configFile);
      yield* Ref.update(world.state, closingDeployments(state));

      const exit = yield* workflowRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(Array.map(facts.releases, Struct.get('draft')), [false]);
      assert.deepStrictEqual(
        Array.map(facts.deployments, (deployment) => {
          return Array.map(deployment.statuses, Struct.get('state'));
        }),
        [
          [state, 'pending'],
          ['success', 'in_progress'],
        ],
      );
    });
  });

  it.effect('makes the published release the latest only where the Project claims it, and never a prerelease', () => {
    return Effect.gen(function* () {
      const released = yield* Effect.forEach(['1.3.0', '1.3.0-beta.0'], approvedClaimingLatest, {
        concurrency: 1,
      });

      assert.deepStrictEqual(released, [
        {
          latest: true,
          releases: [[false, false]],
        },
        {
          latest: false,
          releases: [[false, true]],
        },
      ]);
    });
  });

  it.effect('ends in the same world when the run after the approval is cut off after any write and run again', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const approved = approvedWorld(configFile);
      const uninterrupted = yield* approved;
      yield* cutOffAfter(uninterrupted, 1000);
      yield* workflowRun(uninterrupted, configFile, 'run-2');
      const writes = yield* writesOf(uninterrupted);
      const expected = yield* factsOf(uninterrupted);

      const reruns = yield* Effect.forEach(
        Array.range(1, writes),
        (cut) => {
          return Effect.gen(function* () {
            const world = yield* approved;
            yield* cutOffAfter(world, cut);
            const cutOff = yield* workflowRun(world, configFile, 'run-2');
            yield* uncut(world);
            const rerun = yield* workflowRun(world, configFile, 'run-2');
            const facts = yield* factsOf(world);

            return {
              cutOff: Exit.hasInterrupts(cutOff),
              facts,
              rerun: Exit.isSuccess(rerun),
            };
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.strictEqual(writes, 3);
      assert.deepStrictEqual(
        reruns,
        Array.map(Array.range(1, writes), () => {
          return {
            cutOff: true,
            facts: expected,
            rerun: true,
          };
        }),
      );
    });
  });

  it.effect('releases a newer version while an older one awaits approval, and finishes the older once approved', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');
      yield* checkoutVersion(world, configFile, {
        commit: NEXT_COMMIT,
        version: '1.4.0',
      });

      yield* workflowRun(world, configFile, 'run-2');
      const both = yield* factsOf(world);
      const waiting = yield* summaryOf(world, 'run-2');
      yield* approveOnNpm(world, '1.3.0');
      const exit = yield* workflowRun(world, configFile, 'run-3');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(both.tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
        'widgets@1.4.0': NEXT_COMMIT,
      });
      assert.include(waiting, '- @acme/widgets 1.4.0 (widgets@1.4.0)');
      assert.include(waiting, '- @acme/widgets 1.3.0 (widgets@1.3.0)');
      const facts = yield* factsOf(world);
      assert.deepStrictEqual(
        Array.map(facts.deployments, (deployment) => {
          return [deployment.payload.version, deployment.statuses[0]?.state];
        }),
        [
          ['1.3.0', 'success'],
          ['1.4.0', 'pending'],
        ],
      );
      assert.deepStrictEqual(
        Array.map(facts.releases, (release) => {
          return [release.tag, release.draft];
        }),
        [
          ['widgets@1.3.0', false],
          ['widgets@1.4.0', true],
        ],
      );
      const summary = yield* summaryOf(world, 'run-3');
      assert.include(summary, '### Awaiting approval\n\n- @acme/widgets 1.4.0 (widgets@1.4.0)');
      assert.notInclude(summary, '- @acme/widgets 1.3.0 (widgets@1.3.0)');
    });
  });

  it.effect('lists every version awaiting approval with the commands that approve and reject it', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();

      yield* workflowRun(world, configFile, 'run-1');

      const summary = yield* summaryOf(world, 'run-1');
      assert.include(summary, `- @acme/widgets 1.3.0 (widgets@1.3.0): approve with \`npx release-kit approve --config ${configFile} @acme/widgets@1.3.0\`, or reject with \`npx release-kit reject --config ${configFile} @acme/widgets@1.3.0\`.`);
    });
  });
});
