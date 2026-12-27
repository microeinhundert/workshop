import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, pipe, Ref, String, Struct } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { ReleaseEventSchema } from '#src/features/plan/model/release-event.ts';
import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { attach, handmadeProject, startedRuns, waitingProject } from '#tests/helpers/attach-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import type { World } from '#tests/helpers/fake-world.ts';
import { changedAfterPlanning, changeFiles, checkoutFirst, checkoutNext, deleteSchema, deployAlone, descriptionsOf, shownFiles } from '#tests/helpers/files-run.ts';
import { ONLY_PERSON_CONFIG, waitingFiles } from '#tests/helpers/person-files.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';
import { cutOffAfter, factsOf, uncut, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES, workflowRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * The write after which the release job is done with a version waiting for a person: its tag, its draft and the schema.
 */
const DRAFTED = 3;

/**
 * A manual run on `main` that gives `@acme/widgets` 1.3.0 up.
 */
const REJECTING = ReleaseEventSchema.cases.dispatch.make({
  branch: 'main',
  reject: {
    version: '1.3.0',
    workspace: '@acme/widgets',
  },
});

layer(SCENARIO_SERVICES)('A version waiting for a person, changed meanwhile', (it) => {
  it.effect('is published by the deploy job itself where the last file is attached after that job planned', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* handmadeProject();
      yield* cutOffAfter(world, DRAFTED);
      yield* workflowRun(world, configFile, 'run-1');
      yield* uncut(world);
      const { releases } = yield* Ref.get(world.state);
      const changed = yield* changedAfterPlanning(world, releases);

      yield* changeFiles(world, (assets) => {
        return [...assets, attachedAsset(2, 'widgets-1.3.0.tar.gz')];
      });

      const exit = yield* deployAlone(world, configFile, changed);

      const shown = yield* shownFiles(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: success < in_progress'],
        latest: 'widgets@1.3.0',
        releases: {
          'widgets@1.3.0': 'published with schema.json, widgets-1.3.0.tar.gz',
        },
      });
    });
  });

  it.effect('is published by the deploy job itself where the last file is attached right before that job records the version, when attach finds no Deployment to start a run from', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* handmadeProject();
      yield* cutOffAfter(world, DRAFTED);
      yield* workflowRun(world, configFile, 'run-1');
      yield* uncut(world);
      const { createDeployment } = fakeGitHub(world);

      const attached = changeFiles(world, (assets) => {
        return [...assets, attachedAsset(2, 'widgets-1.3.0.tar.gz')];
      });

      const exit = yield* deployAlone(world, configFile, {
        github: {
          createDeployment: (deployment) => {
            return Effect.andThen(attached, createDeployment(deployment));
          },
        },
      });

      const shown = yield* shownFiles(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: success < in_progress'],
        latest: 'widgets@1.3.0',
        releases: {
          'widgets@1.3.0': 'published with schema.json, widgets-1.3.0.tar.gz',
        },
      });
    });
  });

  it.effect('leaves the latest badge to a newer version the same deploy job publishes, where its own last file is attached after that job planned', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(ONLY_PERSON_CONFIG);
      const { releases } = yield* Ref.get(world.state);
      yield* checkoutNext(world, configFile);
      yield* workflowRun(world, configFile, 'run-2');
      yield* checkoutFirst(world, configFile);
      const changed = yield* changedAfterPlanning(world, releases);

      yield* Ref.update(world.state, (state): World => {
        return Struct.assign(state, {
          releases: Array.map(state.releases, (release) => {
            return Struct.assign(release, {
              assets: [attachedAsset(release.id, `widgets-${pipe(release.tag, String.replace('widgets@', ''))}.tar.gz`)],
            });
          }),
        });
      });

      const exit = yield* deployAlone(world, configFile, changed);

      const shown = yield* shownFiles(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: inactive < success < in_progress < pending', '1.4.0: success < in_progress < pending'],
        latest: 'widgets@1.4.0',
        releases: {
          'widgets@1.3.0': 'published with widgets-1.3.0.tar.gz',
          'widgets@1.4.0': 'published with widgets-1.4.0.tar.gz',
        },
      });
    });
  });

  it.effect('fails the deploy job where the draft also lacks a file of the workflow, which a person cannot attach', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      yield* deleteSchema(world);

      const exit = yield* deployAlone(world, configFile);

      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.include(refusalText(exit), 'The GitHub Release on widgets@1.3.0 lacks schema.json, though the release job attached every file it builds');
      assert.include(refusalText(exit), 'GitHub reruns no run older than 30 days: release a new version then');
    });
  });

  it.effect('fails the deploy job where its draft is gone, which a rerun of the run drafts again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject(ONLY_PERSON_CONFIG);

      yield* Ref.update(world.state, (state): World => {
        return Struct.assign(state, {
          releases: [],
        });
      });

      const exit = yield* deployAlone(world, configFile);
      const again = yield* workflowRun(world, configFile, 'run-1');

      const shown = yield* shownFiles(world);
      assert.include(refusalText(exit), 'it is no longer one draft that waits for widgets-1.3.0.tar.gz');
      assert.include(refusalText(exit), 'GitHub reruns no run older than 30 days: release a new version then');
      assert.isTrue(Exit.isSuccess(again));
      assert.deepStrictEqual(shown, waitingFiles());
    });
  });

  it.effect('waits again where a person deletes the file they attached', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();

      yield* attach({
        configFile,
        world,
      });

      yield* changeFiles(
        world,
        Array.filter((asset) => {
          return asset.name === 'schema.json';
        }),
      );

      const runs = yield* startedRuns(world, configFile);

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(Array.map(runs, Exit.isSuccess), [true]);
      assert.deepStrictEqual(shown, waitingFiles('schema.json'));
    });
  });

  it.effect('is given up by the reject input of a manual run, and no later run or person takes it up again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* waitingProject();
      const rejectRun = workflowRunOn(REJECTING);

      const exit = yield* rejectRun(world, configFile, 'reject-1');
      const late = yield* workflowRun(world, configFile, 'run-1');

      const person = yield* attach({
        configFile,
        world,
      });

      const { releases } = yield* factsOf(world);
      const descriptions = yield* descriptionsOf(world);
      assert.deepStrictEqual([Exit.isSuccess(exit), Exit.isSuccess(late)], [true, true]);
      assert.deepStrictEqual(releases, []);
      assert.include(descriptions, REJECTION_MARKER);
      assert.include(refusalText(person), '@acme/widgets 1.3.0 was rejected');
    });
  });
});
