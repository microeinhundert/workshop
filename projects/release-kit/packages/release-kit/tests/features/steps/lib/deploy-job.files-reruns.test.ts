import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit } from 'effect';

import { checkoutFirst, checkoutNext, cutOffProject, FILES_ATTACHED, filesProject, RELEASE_WRITES, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { meetingPoint } from '#tests/helpers/meeting-point.ts';
import { cutOffAfter, factsOf, PUSH_TO_MAIN, summaryOf, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * What the world shows of both versions' releases once every file is out.
 */
const BOTH_RELEASED = {
  'widgets@1.3.0': 'published with schema.json, widgets-1.3.0.tar.gz',
  'widgets@1.4.0': 'published with schema.json, widgets-1.4.0.tar.gz',
};

layer(SCENARIO_SERVICES)('Reruns of a release of files', (it) => {
  it.effect('writes nothing on a rerun of a finished release', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;
      const first = yield* writesDuring(world, workflowRun(world, configFile, 'run-1'));

      const second = yield* writesDuring(world, workflowRun(world, configFile, 'run-1'));

      assert.deepStrictEqual([first, second], [RELEASE_WRITES, 0]);
    });
  });

  it.effect.each(Array.range(1, RELEASE_WRITES))('ends in the same world when the run is cut off after write %i and run again', (write) => {
    return Effect.gen(function* () {
      const uninterrupted = yield* filesProject;
      yield* workflowRun(uninterrupted.world, uninterrupted.configFile, 'run-1');
      const expected = yield* factsOf(uninterrupted.world);
      const { configFile, world } = yield* cutOffProject(write);

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const facts = yield* factsOf(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(facts, expected);
    });
  });

  it.effect.each(Array.range(1, RELEASE_WRITES))('releases the next version beside one cut off after write %i, which a rerun finishes without taking its place', (write) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(write);
      yield* checkoutNext(world, configFile);
      const second = yield* workflowRun(world, configFile, 'run-2');
      const between = yield* shownFiles(world);
      yield* checkoutFirst(world, configFile);

      const rerun = yield* workflowRun(world, configFile, 'run-1');

      const after = yield* shownFiles(world);
      assert.deepStrictEqual([Exit.isSuccess(second), Exit.isSuccess(rerun)], [true, true]);
      assert.deepStrictEqual([between.latest, between.releases['widgets@1.4.0']], ['widgets@1.4.0', BOTH_RELEASED['widgets@1.4.0']]);
      assert.deepStrictEqual([after.latest, after.releases], ['widgets@1.4.0', BOTH_RELEASED]);
      assert.lengthOf(after.deployments, 2);
    });
  });

  it.effect('publishes an older version finished late without the latest badge, its Deployment inactive', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* checkoutNext(world, configFile);
      yield* workflowRun(world, configFile, 'run-2');
      yield* checkoutFirst(world, configFile);

      yield* workflowRun(world, configFile, 'run-1');

      const summary = yield* summaryOf(world, 'run-1');
      const { deployments } = yield* shownFiles(world);
      assert.deepStrictEqual(deployments, ['1.4.0: success < in_progress', '1.3.0: inactive < in_progress']);
      assert.include(summary, '- @acme/widgets 1.3.0: released into prod, its GitHub Release on widgets@1.3.0 published without the latest badge, since 1.4.0 is the newer release.');
    });
  });

  it.effect('leaves the latest badge to a newer version whose run was cut off between its publication and the last status', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* checkoutNext(world, configFile);
      yield* cutOffAfter(world, RELEASE_WRITES - 1);
      yield* workflowRun(world, configFile, 'run-2');
      yield* uncut(world);
      yield* checkoutFirst(world, configFile);

      yield* workflowRun(world, configFile, 'run-1');

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(shown, {
        deployments: ['1.4.0: success < in_progress', '1.3.0: inactive < in_progress'],
        latest: 'widgets@1.4.0',
        releases: BOTH_RELEASED,
      });
    });
  });

  it.effect('publishes two versions that are complete at once in one job, the newer one last, with the badge', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      yield* checkoutNext(world, configFile);

      yield* workflowRun(world, configFile, 'run-2');

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: inactive < success < in_progress', '1.4.0: success < in_progress'],
        latest: 'widgets@1.4.0',
        releases: BOTH_RELEASED,
      });
    });
  });

  it.effect('ends two concurrent runs of one version in the world of one run', () => {
    return Effect.gen(function* () {
      const alone = yield* filesProject;
      yield* workflowRun(alone.world, alone.configFile, 'run-1');
      const expected = yield* shownFiles(alone.world);
      const { configFile, world } = yield* filesProject;
      const meeting = yield* meetingPoint(2);
      const contendedRun = workflowRunOn(PUSH_TO_MAIN, meeting.meet);

      const exits = yield* Effect.all([contendedRun(world, configFile, 'run-1'), contendedRun(world, configFile, 'run-2')], {
        concurrency: 'unbounded',
      });

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(Array.map(exits, Exit.isSuccess), [true, true]);
      assert.deepStrictEqual(shown, expected);
    });
  });
});
