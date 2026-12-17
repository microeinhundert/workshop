import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Struct } from 'effect';

import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { forkWorld } from '#tests/helpers/fake-world.ts';
import { deployRunOf, distTagsOf, laneHistory, moveByHand, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { approveOnNpm, checkoutVersion, cutOffAfter, factsOf, summaryOf, uncut, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('Release stages: drift and rollback', (it) => {
  it.effect('corrects a dist-tag moved back by hand on the next run, and reports the drift', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* moveByHand(world, 'latest', '1.2.0');

      const exit = yield* workflowRun(world, configFile, 'run-drift');
      const distTags = yield* distTagsOf(world);
      const summary = yield* summaryOf(world, 'run-drift');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(distTags, {
        latest: '1.3.0',
      });
      assert.include(summary, '### Drift\n\n- `prod` of @acme/widgets: `latest` pointed at 1.2.0, not its intended release 1.3.0; moved back to 1.3.0.');
    });
  });

  it.effect('corrects a dist-tag moved forward by hand to the intended release after a rollback', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      yield* moveByHand(world, 'latest', '1.3.0');

      yield* workflowRun(world, configFile, 'run-drift');
      const distTags = yield* distTagsOf(world);
      const summary = yield* summaryOf(world, 'run-drift');

      assert.deepStrictEqual(distTags, {
        latest: '1.2.0',
      });
      assert.include(summary, '- `prod` of @acme/widgets: `latest` pointed at 1.3.0, not its intended release 1.2.0; moved back to 1.2.0.');
    });
  });

  it.effect('rolls a lane back through a manual run, moving only the lane', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const rolledBack = yield* factsOf(world);
      const distTags = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');
      const summary = yield* summaryOf(world, 'run-rollback');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(distTags, {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(history, [
        ['1.2.0', 'inactive'],
        ['1.3.0', 'inactive'],
        ['1.2.0', 'success'],
      ]);
      assert.deepStrictEqual(rolledBack.releases, before.releases);
      assert.deepStrictEqual(rolledBack.latest, before.latest);
      assert.deepStrictEqual(rolledBack.registry, before.registry);
      assert.deepStrictEqual(rolledBack.tags, before.tags);
      assert.include(summary, '- @acme/widgets 1.2.0: deployed to prod under `latest`, replacing 1.3.0.');
    });
  });

  it.effect('deploys the next version as usual after a rollback', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');

      yield* checkoutVersion(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000140',
        version: '1.4.0',
      });
      yield* workflowRun(world, configFile, 'run-next');
      yield* approveOnNpm(world, '1.4.0');
      yield* workflowRun(world, configFile, 'run-next-finish');
      const distTags = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');
      const summary = yield* summaryOf(world, 'run-next-finish');

      assert.deepStrictEqual(distTags, {
        latest: '1.4.0',
      });
      assert.deepStrictEqual(Array.last(history), Option.some(['1.4.0', 'success']));
      assert.notInclude(summary, '### Drift');
    });
  });

  it.effect('does nothing more when the manual run that rolled back is run again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const once = yield* factsOf(world);

      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const twice = yield* factsOf(world);

      assert.deepStrictEqual(twice, once);
    });
  });

  it.effect('ends in the same world when a rollback is cut off after any write and run again', () => {
    return Effect.gen(function* () {
      // Each rerun forks the one released world: releasing both versions again per cut made the case outlast its
      // timeout under a loaded check (#1629).
      const { configFile, world: released } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const uninterrupted = yield* forkWorld(released);
      yield* cutOffAfter(uninterrupted, 1000);
      yield* deployRunOf('prod', '1.2.0')(uninterrupted, configFile, 'run-rollback');
      const writes = yield* writesOf(uninterrupted);
      const expected = yield* factsOf(uninterrupted);

      const reruns = yield* Effect.forEach(
        Array.range(1, writes),
        (cut) => {
          return Effect.gen(function* () {
            const world = yield* forkWorld(released);
            yield* cutOffAfter(world, cut);
            const cutOff = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
            yield* uncut(world);
            const rerun = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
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

  it.effect('goes on with the Deployment a rollback left `in_progress` when it was cut off before its dist-tag moved', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* cutOffAfter(world, 2);
      const cutOff = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const left = yield* laneHistory(world, 'prod');
      const leftTags = yield* distTagsOf(world);
      yield* uncut(world);

      const rerun = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const history = yield* laneHistory(world, 'prod');
      const distTags = yield* distTagsOf(world);
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.hasInterrupts(cutOff));
      assert.deepStrictEqual(Array.last(left), Option.some(['1.2.0', 'in_progress']));
      assert.deepStrictEqual(leftTags, {
        latest: '1.3.0',
      });
      assert.isTrue(Exit.isSuccess(rerun));
      assert.deepStrictEqual(history, [
        ['1.2.0', 'inactive'],
        ['1.3.0', 'inactive'],
        ['1.2.0', 'success'],
      ]);
      assert.deepStrictEqual(distTags, {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(
        Option.map(Array.last(facts.deployments), (deployment) => {
          return Array.map(deployment.statuses, Struct.get('state'));
        }),
        Option.some(['success', 'in_progress']),
      );
    });
  });

  it.effect('leaves a rollback cut off after its dist-tag moved to its rerun, a push run in between reporting it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* cutOffAfter(world, 3);
      yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      yield* uncut(world);

      yield* workflowRun(world, configFile, 'run-push');
      const between = yield* distTagsOf(world);
      const summary = yield* summaryOf(world, 'run-push');
      const rerun = yield* deployRunOf('prod', '1.2.0')(world, configFile, 'run-rollback');
      const history = yield* laneHistory(world, 'prod');

      assert.deepStrictEqual(between, {
        latest: '1.2.0',
      });
      assert.include(summary, 'The `prod` lane of @acme/widgets has an unfinished Deployment of 1.2.0, so its dist-tag `latest` is left at 1.2.0');
      assert.notInclude(summary, '### Drift');
      assert.isTrue(Exit.isSuccess(rerun));
      assert.deepStrictEqual(Array.last(history), Option.some(['1.2.0', 'success']));
    });
  });

  it.effect('refuses a manual run deploying a version the registry never published, writing nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deployRunOf('prod', '1.1.0')(world, configFile, 'run-bad');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('PlanRefused'));
      assert.deepStrictEqual(after, before);
    });
  });
});
