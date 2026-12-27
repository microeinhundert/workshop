import { assert, layer } from '@effect/vitest';
import { Deferred, Effect, Exit, Option, Ref, String } from 'effect';

import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { startedRuns } from '#tests/helpers/attach-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { checkoutFirst, checkoutNext, deployAlone, writesDuring } from '#tests/helpers/files-run.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { cutOffAfter, summaryOf, uncut, WIDGETS_CONFIG, workflowRun } from '#tests/helpers/release-scenario.ts';
import { approveStep, attachStep, NPM_AND_BUILT, NPM_AND_PERSON, rejectStep, runStep, type SharedPlace, sharedProject, shownShared, type StoryStep, WRITES_BEFORE_DEPLOY } from '#tests/helpers/shared-release.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import type { PortOverrides } from '#tests/helpers/world-services.ts';

/**
 * A version tagged and drafted by a run cut off before its deploy job.
 */
const draftedVersion = Effect.gen(function* () {
  const place = yield* sharedProject(NPM_AND_PERSON);
  yield* cutOffAfter(place.world, WRITES_BEFORE_DEPLOY);
  yield* runStep('run-1')(place);
  yield* uncut(place.world);

  return place;
});

/**
 * A write of the deploy job to the files' Deployment: right after it made it, before it reads what the gate asks, or
 * right before it records that the version waits, once it read that.
 */
type DeployMoment = 'made' | 'waits';

/**
 * The deploy job of a version while steps happen at a moment of it: how the job ends.
 */
const deployedDuring = Effect.fnUntraced(function* (place: SharedPlace, moment: DeployMoment, ...steps: readonly StoryStep[]) {
  const reached = yield* Deferred.make<void>();
  const over = yield* Deferred.make<void>();
  const gitHub = fakeGitHub(place.world);

  const held = Effect.andThen(Deferred.succeed(reached, undefined), Deferred.await(over));

  const overrides: PortOverrides = {
    github: {
      createDeployment: Effect.fnUntraced(function* (request) {
        const deployment = yield* gitHub.createDeployment(request);

        if (moment === 'made' && request.payload.kind === 'files') {
          yield* held;
        }

        return deployment;
      }),
      createDeploymentStatus: Effect.fnUntraced(function* (deployment, status) {
        if (moment === 'waits' && String.startsWith(status.description, 'Waiting for')) {
          yield* held;
        }

        yield* gitHub.createDeploymentStatus(deployment, status);
      }),
    },
  };

  const meanwhile = Effect.forEach(
    steps,
    (step) => {
      return step(place);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  const [exit] = yield* Effect.all([deployAlone(place.world, place.configFile, overrides), Deferred.await(reached).pipe(Effect.andThen(meanwhile), Effect.ensuring(Deferred.succeed(over, undefined)))], {
    concurrency: 'unbounded',
  });

  return exit;
});

layer(SCENARIO_SERVICES)('Files beside npm while others work on the version', (it) => {
  it.effect('publishes in the deploy job that finds the version approved and its last file attached after it recorded the Deployment', () => {
    return Effect.gen(function* () {
      const place = yield* draftedVersion;

      const exit = yield* deployedDuring(place, 'made', approveStep, attachStep);

      const shown = yield* shownShared(place);
      assert.deepStrictEqual(failureTag(exit), Option.none());
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 published with acme-widgets-1.3.0.tgz, schema.json, widgets-1.3.0.tar.gz']);
      assert.deepStrictEqual(shown.deployments, ['files 1.3.0 in widgets/prod: success < in_progress', 'package 1.3.0 in widgets/prod: pending']);

      const later = yield* runStep('run-2')(place);
      const after = yield* shownShared(place);
      assert.isTrue(Exit.isSuccess(later));
      assert.deepStrictEqual(after.releases, shown.releases);
      assert.strictEqual(after.latest, 'widgets@1.3.0');
    });
  });

  it.effect('gives the files up in the deploy job that finds the version rejected after it recorded the Deployment', () => {
    return Effect.gen(function* () {
      const place = yield* draftedVersion;

      const exit = yield* deployedDuring(place, 'made', rejectStep);

      const shown = yield* shownShared(place);
      const later = yield* writesDuring(place.world, runStep('run-2')(place));
      assert.deepStrictEqual(failureTag(exit), Option.none());
      assert.deepStrictEqual(shown, {
        deployments: ['files 1.3.0 in widgets/prod: failure', 'package 1.3.0 in widgets/prod: failure < pending'],
        latest: null,
        npm: null,
        releases: [],
      });
      assert.strictEqual(later, 0);
    });
  });

  it.effect('has the next run give the files up where the version was rejected right before the deploy job recorded that it waits', () => {
    return Effect.gen(function* () {
      const place = yield* draftedVersion;

      const exit = yield* deployedDuring(place, 'waits', rejectStep);

      const between = yield* shownShared(place);
      const next = yield* writesDuring(place.world, runStep('run-2')(place));
      const shown = yield* shownShared(place);
      const later = yield* writesDuring(place.world, runStep('run-3')(place));
      assert.deepStrictEqual(failureTag(exit), Option.none());
      assert.deepStrictEqual(between.deployments, ['files 1.3.0 in widgets/prod: pending < failure', 'package 1.3.0 in widgets/prod: failure < pending']);
      assert.deepStrictEqual(shown, {
        deployments: ['files 1.3.0 in widgets/prod: failure < pending < failure', 'package 1.3.0 in widgets/prod: failure < pending'],
        latest: null,
        npm: null,
        releases: [],
      });
      const summary = yield* summaryOf(place.world, 'run-2');
      assert.strictEqual(next, 1);
      assert.include(summary, '- @acme/widgets 1.3.0: rejected; no draft GitHub Release is left on widgets@1.3.0, its files deleted with it and the tag kept.');
      assert.strictEqual(later, 0);
    });
  });

  it.effect('has the run that `attach` starts after the approval publish the release', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* approveStep(place);
      yield* startedRuns(place.world, place.configFile);
      yield* attachStep(place);

      yield* startedRuns(place.world, place.configFile);

      const shown = yield* shownShared(place);
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 published with acme-widgets-1.3.0.tgz, schema.json, widgets-1.3.0.tar.gz']);
    });
  });

  it.effect('starts no run from `attach` before the approval, and has the run that `approve` starts publish the release', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);
      yield* runStep('run-1')(place);
      yield* attachStep(place);
      const { dispatches } = yield* Ref.get(place.world.state);
      yield* approveStep(place);

      yield* startedRuns(place.world, place.configFile);

      const shown = yield* shownShared(place);
      assert.deepStrictEqual(dispatches, []);
      assert.deepStrictEqual(shown.releases, ['widgets@1.3.0 published with acme-widgets-1.3.0.tgz, schema.json, widgets-1.3.0.tar.gz']);
    });
  });

  it.effect('publishes an older version whose file arrives last without taking the latest badge from a newer one', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject(NPM_AND_PERSON);

      const next: SharedPlace = {
        ...place,
        version: '1.4.0',
      };

      yield* runStep('run-1')(place);
      yield* approveStep(place);
      yield* checkoutNext(place.world, place.configFile);
      yield* runStep('run-2')(next);
      yield* attachStep(next);
      yield* approveStep(next);
      yield* runStep('run-3')(next);
      const between = yield* shownShared(next);
      yield* checkoutFirst(place.world, place.configFile);
      yield* attachStep(place);
      yield* checkoutNext(place.world, place.configFile);

      const exit = yield* runStep('run-4')(next);

      const shown = yield* shownShared(next);
      assert.isTrue(Exit.isSuccess(exit));
      assert.strictEqual(between.latest, 'widgets@1.4.0');
      assert.strictEqual(shown.latest, 'widgets@1.4.0');
      assert.sameMembers([...shown.releases], ['widgets@1.3.0 published with acme-widgets-1.3.0.tgz, schema.json, widgets-1.3.0.tar.gz', 'widgets@1.4.0 published with acme-widgets-1.4.0.tgz, schema.json, widgets-1.4.0.tar.gz']);
    });
  });

  it.effect('drafts nothing for a files target added to a workspace whose version is published already', () => {
    return Effect.gen(function* () {
      const place = yield* sharedProject({
        ...NPM_AND_BUILT,
        targets: WIDGETS_CONFIG.targets,
      });

      yield* runStep('run-1')(place);
      yield* approveStep(place);
      yield* runStep('run-2')(place);
      const before = yield* shownShared(place);
      const configFile = yield* filesRepository('1.3.0', NPM_AND_BUILT);

      const writes = yield* writesDuring(place.world, workflowRun(place.world, configFile, 'run-3'));

      const after = yield* shownShared(place);
      assert.strictEqual(writes, 0);
      assert.deepStrictEqual(before.releases, ['widgets@1.3.0 published with acme-widgets-1.3.0.tgz']);
      assert.deepStrictEqual(after, before);
    });
  });
});
