import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { deployRunOf, distTagsOf, laneHistory, moveByHand, overtakenWorld, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { approveOnNpm, checkoutVersion, cutOffAfter, factsOf, summaryOf, uncut, WIDGETS_CONFIG, widgetsRepository, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';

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

layer(NodeServices.layer)('Release stages: lanes', (it) => {
  it.effect('corrects a dist-tag moved back by hand on the next run, and reports the drift', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* moveByHand(world, 'latest', '1.2.0');

      const exit = yield* workflowRun(world, configFile, 'run-drift');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.3.0',
      });
      const summary = yield* summaryOf(world, 'run-drift');
      assert.include(summary, '### Drift\n\n- `prod` of @acme/widgets: `latest` pointed at 1.2.0, not its intended release 1.3.0; moved back to 1.3.0.');
    });
  });

  it.effect('corrects a dist-tag moved forward by hand to the intended release after a rollback', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      yield* moveByHand(world, 'latest', '1.3.0');

      yield* workflowRun(world, configFile, 'run-drift');

      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.2.0',
      });
      assert.include(yield* summaryOf(world, 'run-drift'), '- `prod` of @acme/widgets: `latest` pointed at 1.3.0, not its intended release 1.2.0; moved back to 1.2.0.');
    });
  });

  it.effect('rolls a lane back through a manual run, moving only the lane, and deploys the next version as usual', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const rolledBack = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(yield* laneHistory(world, 'prod'), [
        ['1.2.0', 'inactive'],
        ['1.3.0', 'inactive'],
        ['1.2.0', 'success'],
      ]);
      assert.deepStrictEqual(rolledBack.releases, before.releases);
      assert.deepStrictEqual(rolledBack.latest, before.latest);
      assert.deepStrictEqual(rolledBack.registry, before.registry);
      assert.deepStrictEqual(rolledBack.tags, before.tags);
      assert.include(yield* summaryOf(world, 'run-rollback'), '- @acme/widgets 1.2.0: deployed to prod under `latest`, replacing 1.3.0.');

      yield* checkoutVersion(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000140',
        version: '1.4.0',
      });
      yield* workflowRun(world, configFile, 'run-next');
      yield* approveOnNpm(world, '1.4.0');
      yield* workflowRun(world, configFile, 'run-next-finish');

      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.4.0',
      });
      assert.deepStrictEqual(Array.last(yield* laneHistory(world, 'prod')), Option.some(['1.4.0', 'success']));
      assert.notInclude(yield* summaryOf(world, 'run-next-finish'), '### Drift');
    });
  });

  it.effect('does nothing more when the manual run that rolled back is run again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const once = yield* factsOf(world);

      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');

      assert.deepStrictEqual(yield* factsOf(world), once);
    });
  });

  it.effect('ends in the same world when a rollback is cut off after any write and run again', () => {
    return Effect.gen(function* () {
      const released = releasedWorld(['1.2.0', '1.3.0']);
      const uninterrupted = yield* released;
      yield* cutOffAfter(uninterrupted.world, 1000);
      yield* deployRunOf('prod', '1.2.0')(uninterrupted.world, uninterrupted.configFile, 'run-rollback');
      const writes = yield* writesOf(uninterrupted.world);
      const expected = yield* factsOf(uninterrupted.world);

      const reruns = yield* Effect.forEach(
        Array.range(1, writes),
        (cut) => {
          return Effect.gen(function* () {
            const { configFile, world } = yield* released;
            yield* cutOffAfter(world, cut);
            const cutOff = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
            yield* uncut(world);
            const rerun = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');

            return {
              cutOff: Exit.hasInterrupts(cutOff),
              facts: yield* factsOf(world),
              rerun: Exit.isSuccess(rerun),
            };
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.strictEqual(writes, 4);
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

  it.effect('refuses a manual run deploying a version the registry never published, writing nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deployRunOf('prod', '1.1.0')(world, configFile, 'run-bad');

      assert.deepStrictEqual(failureTag(exit), Option.some('PlanRefused'));
      assert.deepStrictEqual(yield* factsOf(world), before);
    });
  });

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
      const registry = (yield* factsOf(world)).registry;

      const exit = yield* deployRunOf('prod', '1.3.0')(world, configFile, 'run-sign-1.3.0');

      assert.deepStrictEqual(awaiting, {
        latest: '1.2.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(Array.last(awaitingProd), Option.some(['1.3.0', 'pending']));
      assert.include(summary, '- @acme/widgets 1.3.0 to prod: sign off with a manual run of the release workflow with `target` @acme/widgets, `version` 1.3.0 and `lane` prod.');
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.3.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(yield* laneHistory(world, 'prod'), [
        ['1.2.0', 'inactive'],
        ['1.3.0', 'success'],
      ]);
      assert.deepStrictEqual((yield* factsOf(world)).registry, registry);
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

      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.3.0',
        staging: '1.3.0',
      });
      assert.deepStrictEqual(yield* laneHistory(world, 'prod'), [['1.3.0', 'success']]);
    });
  });

  it.effect('records a late approval of an older version on npmjs.com as superseded, and moves the dist-tag back', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* overtakenWorld();
      const before = yield* factsOf(world);
      yield* approveOnNpm(world, '1.3.0');
      const approvedLate = yield* distTagsOf(world);

      const exit = yield* workflowRun(world, configFile, 'run-4');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(approvedLate, {
        latest: '1.3.0',
      });
      assert.deepStrictEqual(yield* distTagsOf(world), {
        latest: '1.4.0',
      });
      assert.deepStrictEqual(yield* laneHistory(world, 'prod'), [
        ['1.3.0', 'inactive'],
        ['1.4.0', 'success'],
      ]);
      const facts = yield* factsOf(world);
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
      const summary = yield* summaryOf(world, 'run-4');
      assert.include(summary, "- @acme/widgets 1.3.0: approved on npm after a newer release became prod's intended one, so its Deployment is superseded and its GitHub Release published without the latest badge.");
      assert.include(summary, '- `prod` of @acme/widgets: `latest` pointed at 1.3.0, not its intended release 1.4.0; moved back to 1.4.0.');
    });
  });
});
