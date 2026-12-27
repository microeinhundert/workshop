import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Ref, Struct } from 'effect';

import { releaseJob } from '#src/features/steps/lib/release-job.ts';
import { failureTag, refusalText } from '#tests/helpers/approval-scenario.ts';
import { changedAfterPlanning, changeFiles, changeRelease, checkoutNext, cutOffProject, deleteSchema, deployAlone, descriptionsOf, FILES_ATTACHED, filesProject, shownFiles } from '#tests/helpers/files-run.ts';
import { factsOf, PUSH_TO_MAIN, summaryOf, workflowRun } from '#tests/helpers/release-scenario.ts';
import { inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('Release of files changed by hand', (it) => {
  it.effect('builds and attaches a file again that a person deleted from the draft, on a rerun of the run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* deleteSchema(world);

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const { releases } = yield* shownFiles(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(releases, {
        'widgets@1.3.0': 'published with widgets-1.3.0.tar.gz, schema.json',
      });
    });
  });

  it.effect('publishes nothing where a file is deleted between the release and the deploy job, whose Deployment waits for it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* deleteSchema(world);

      const exit = yield* deployAlone(world, configFile);

      const shown = yield* shownFiles(world);
      const descriptions = yield* descriptionsOf(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: pending'],
        latest: null,
        releases: {
          'widgets@1.3.0': 'draft with widgets-1.3.0.tar.gz',
        },
      });
      assert.deepStrictEqual(descriptions, ['Waiting for 1 file: schema.json.']);
    });
  });

  it.effect('finishes a release whose Deployment waits for a deleted file on a rerun of the run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* deleteSchema(world);
      yield* deployAlone(world, configFile);

      yield* workflowRun(world, configFile, 'run-1');

      const { deployments, latest } = yield* shownFiles(world);
      assert.deepStrictEqual([deployments, latest], [['1.3.0: success < in_progress < pending'], 'widgets@1.3.0']);
    });
  });

  it.effect('publishes nothing where a file is deleted after the deploy job planned, leaving the Deployment open for the next run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      const { releases } = yield* Ref.get(world.state);
      const changed = yield* changedAfterPlanning(world, releases);
      yield* deleteSchema(world);

      const exit = yield* deployAlone(world, configFile, changed);

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.include(refusalText(exit), 'GitHub reruns no run older than 30 days: release a new version then');
      assert.deepStrictEqual(shown, {
        deployments: ['1.3.0: '],
        latest: null,
        releases: {
          'widgets@1.3.0': 'draft with widgets-1.3.0.tar.gz',
        },
      });
    });
  });

  it.effect('names a version whose file was deleted in a later version’s run, which releases the later one all the same', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED + 1);
      yield* deleteSchema(world);
      yield* checkoutNext(world, configFile);

      const exit = yield* workflowRun(world, configFile, 'run-2');

      const { latest, releases } = yield* shownFiles(world);
      const summary = yield* summaryOf(world, 'run-2');
      assert.isTrue(Exit.isSuccess(exit));
      assert.strictEqual(latest, 'widgets@1.4.0');
      assert.deepStrictEqual(releases, {
        'widgets@1.3.0': 'draft with widgets-1.3.0.tar.gz',
        'widgets@1.4.0': 'published with schema.json, widgets-1.4.0.tar.gz',
      });
      assert.include(summary, '@acme/widgets 1.3.0 still lacks schema.json on its GitHub Release: rerun the run that tagged widgets@1.3.0');
    });
  });

  it.effect('replaces a half-uploaded file before it publishes, keeping the whole one', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* changeFiles(
        world,
        Array.map((asset) => {
          if (asset.name !== 'schema.json') {
            return asset;
          }

          return Struct.assign(asset, {
            size: 0,
            state: 'starter',
          });
        }),
      );

      yield* workflowRun(world, configFile, 'run-1');

      const { releases } = yield* factsOf(world);
      assert.deepStrictEqual(
        Array.map(releases, ({ assets, draft }) => {
          return [draft, Array.map(assets, Struct.pick(['id', 'name', 'state']))];
        }),
        [
          [
            false,
            [
              {
                id: 101,
                name: 'widgets-1.3.0.tar.gz',
                state: 'uploaded',
              },
              {
                id: 102,
                name: 'schema.json',
                state: 'uploaded',
              },
            ],
          ],
        ],
      );
    });
  });

  it.effect('attaches nothing to a GitHub Release a person published after the release job planned', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* deleteSchema(world);
      const { releases } = yield* Ref.get(world.state);
      const changed = yield* changedAfterPlanning(world, releases);
      yield* changeRelease(
        world,
        Struct.assign({
          draft: false,
        }),
      );

      const exit = yield* releaseJob(
        {
          configFlag: configFile,
          event: PUSH_TO_MAIN,
        },
        [
          {
            commit: 'c0ffee0000000000000000000000000000000001',
            file: {
              file: '/artifacts/schema.json',
              name: 'schema.json',
            },
            kind: 'files',
            version: '1.3.0',
            workspace: '@acme/widgets',
          },
        ],
      ).pipe(inJob(world, 'run-1', changed), Effect.exit);

      const shown = yield* shownFiles(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.deepStrictEqual(shown.releases, {
        'widgets@1.3.0': 'published with widgets-1.3.0.tar.gz',
      });
    });
  });

  it.effect('finishes a release whose complete draft a person published, changing nothing of it', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* cutOffProject(FILES_ATTACHED);
      yield* changeRelease(
        world,
        Struct.assign({
          draft: false,
        }),
      );
      const before = yield* factsOf(world);

      yield* workflowRun(world, configFile, 'run-1');

      const after = yield* factsOf(world);
      const { deployments } = yield* shownFiles(world);
      assert.deepStrictEqual(after.releases, before.releases);
      assert.deepStrictEqual(deployments, ['1.3.0: success < in_progress']);
    });
  });

  it.effect('refuses to publish a version with a second GitHub Release on its tag, made after the deploy job planned', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;
      yield* workflowRun(world, configFile, 'run-1');
      yield* changeRelease(
        world,
        Struct.assign({
          draft: true,
        }),
      );
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          deployments: [],
        });
      });
      const { releases } = yield* Ref.get(world.state);
      const changed = yield* changedAfterPlanning(world, releases);
      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          releases: [...state.releases, ...state.releases],
        });
      });

      const exit = yield* deployAlone(world, configFile, changed);

      const { releases: drafts } = yield* factsOf(world);
      assert.deepStrictEqual(failureTag(exit), Option.some('ReleaseConflict'));
      assert.deepStrictEqual(Array.map(drafts, Struct.get('draft')), [true, true]);
    });
  });
});
