import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { deployRunOf, distTagsOf, laneHistory, overtakenWorld, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { approveOnNpm, checkoutVersion, factsOf, summaryOf, WIDGETS_CONFIG, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * `widgets` with `@acme/widgets` staged into `staging` (approved on npm under the `staging` dist-tag) and promoted to
 * `prod` (under `latest`), which waits for a sign-off.
 */
const CHAINED: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    prod: {
      after: 'staging',
      approval: true,
      source: 'release',
    },
    staging: {
      approval: true,
      source: 'release',
    },
  },
};

layer(SCENARIO_SERVICES)('Release stages: promotions and late approvals', (it) => {
  it.effect('promotes a release along its `after` chain, the same version, behind the next lane’s sign-off', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0'], CHAINED);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-sign-1.2.0');
      yield* checkoutVersion(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000130',
        version: '1.3.0',
      });
      yield* workflowRun(world, configFile, 'run-stage');
      yield* approveOnNpm(world, '1.3.0');

      yield* workflowRun(world, configFile, 'run-finish');
      const awaiting = yield* distTagsOf(world);
      const awaitingProd = yield* laneHistory(world, 'prod');
      const summary = yield* summaryOf(world, 'run-finish');
      const before = yield* factsOf(world);

      const exit = yield* deployRunOf('prod', '1.3.0')(world, configFile, 'run-sign-1.3.0');
      const signedOff = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(awaiting, {
        latest: '1.2.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(Array.last(awaitingProd), Option.some(['1.3.0', 'pending']));
      assert.include(summary, '- @acme/widgets 1.3.0 to prod: sign off with a manual run of the release workflow with `target` @acme/widgets, `version` 1.3.0 and `lane` prod.');
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(signedOff, {
        latest: '1.3.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(history, [
        ['1.2.0', 'inactive'],
        ['1.3.0', 'success'],
      ]);
      assert.deepStrictEqual(after.registry, before.registry);
    });
  });

  it.effect('promotes into a lane without approval in the same run that finishes the first lane', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0', {
        ...CHAINED,
        lanes: {
          ...CHAINED.lanes,
          prod: {
            after: 'staging',
            approval: false,
            source: 'release',
          },
        },
      });

      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');
      yield* approveOnNpm(world, '1.3.0');

      yield* workflowRun(world, configFile, 'run-2');
      const distTags = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');

      assert.deepStrictEqual(distTags, {
        latest: '1.3.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(history, [['1.3.0', 'success']]);
    });
  });

  it.effect('records a late approval of an older version on npmjs.com as superseded, and moves the dist-tag back', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* overtakenWorld();
      const before = yield* factsOf(world);
      yield* approveOnNpm(world, '1.3.0');
      const approvedLate = yield* distTagsOf(world);

      const exit = yield* workflowRun(world, configFile, 'run-4');
      const distTags = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');
      const facts = yield* factsOf(world);
      const summary = yield* summaryOf(world, 'run-4');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(approvedLate, {
        latest: '1.3.0',
      });
      assert.deepStrictEqual(distTags, {
        latest: '1.4.0',
      });
      assert.deepStrictEqual(history, [
        ['1.3.0', 'inactive'],
        ['1.4.0', 'success'],
      ]);
      assert.deepStrictEqual(
        Array.map(facts.releases, (release) => {
          return [release.tag, release.draft];
        }),
        [
          ['widgets@1.3.0', false],
          ['widgets@1.4.0', false],
        ],
      );
      assert.deepStrictEqual(facts.latest, before.latest);
      assert.include(summary, "- @acme/widgets 1.3.0: approved on npm after a newer release became prod's intended one, so its Deployment is superseded and its GitHub Release published without the latest badge.");
      assert.include(summary, '- `prod` of @acme/widgets: `latest` pointed at 1.3.0, not its intended release 1.4.0; moved back to 1.4.0.');
    });
  });
});
