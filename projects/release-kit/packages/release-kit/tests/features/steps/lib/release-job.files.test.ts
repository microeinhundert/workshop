import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Ref, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { releaseJob } from '#src/features/steps/lib/release-job.ts';
import type { BuiltArtifact } from '#src/features/steps/model/artifact.ts';
import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { makeWorld, RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { filesProject, NEXT_COMMIT, shownFiles, writesDuring } from '#tests/helpers/files-run.ts';
import { filesRepository } from '#tests/helpers/files-scenario.ts';
import { FILES_CONFIG, FILES_PUBLISHED } from '#tests/helpers/observed-files.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';
import { factsOf, PUSH_TO_MAIN, summaryOf, workflowRun, writesOf } from '#tests/helpers/release-scenario.ts';
import { inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * A Project of `@acme/widgets`' file, released into `downloads` without approval,
 * and the npm package of another workspace, `@acme/gadgets`, staged into `prod`.
 */
const SHARED_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    downloads: {
      approval: false,
      source: 'release',
    },
    prod: {
      approval: true,
      source: 'release',
    },
  },
  targets: [
    {
      files: [
        {
          file: 'schema.json',
          name: 'schema.json',
        },
      ],
      kind: 'files',
      lanes: ['downloads'],
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
    {
      kind: 'npm',
      lanes: ['prod'],
      tag: 'gadgets@{version}',
      workspace: '@acme/gadgets',
    },
  ],
};

/**
 * `schema.json` of `@acme/widgets` 1.3.0 as the build job of another commit made it.
 */
const FOREIGN_FILE: BuiltArtifact = {
  commit: NEXT_COMMIT,
  file: {
    file: '/artifacts/schema.json',
    name: 'schema.json',
  },
  kind: 'files',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

layer(SCENARIO_SERVICES)('Release of files', (it) => {
  it.effect('tags the version, drafts it with its changelog entry and files, and publishes it, writing nothing to npm', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const { registry, releases, tags } = yield* factsOf(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(registry, {});
      assert.deepStrictEqual(tags, {
        'widgets@1.3.0': RELEASED_COMMIT,
      });
      assert.deepStrictEqual(Array.map(releases, Struct.pick(['body', 'draft', 'prerelease', 'tag'])), [
        {
          body: '### Minor Changes\n\n- 1a2b3c4: Widgets fold flat.',
          draft: false,
          prerelease: false,
          tag: 'widgets@1.3.0',
        },
      ]);
    });
  });

  it.effect('records the release in a Deployment of its lane that names its files', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      yield* workflowRun(world, configFile, 'run-1');

      const { deployments } = yield* factsOf(world);
      assert.deepStrictEqual(Array.map(deployments, Struct.pick(['environment', 'payload', 'ref'])), [
        {
          environment: 'widgets/prod',
          payload: {
            files: [
              {
                builder: 'workflow',
                name: 'schema.json',
              },
              {
                builder: 'workflow',
                name: 'widgets-1.3.0.tar.gz',
              },
            ],
            handle: 'widgets@1.3.0',
            kind: 'files',
            run: 'run-1',
            target: '@acme/widgets',
            version: '1.3.0',
          },
          ref: 'widgets@1.3.0',
        },
      ]);
      assert.deepStrictEqual(
        Array.map(deployments, ({ statuses }) => {
          return Array.head(statuses);
        }),
        [Option.some(FILES_PUBLISHED)],
      );
    });
  });

  it.effect('says in the summary what the release job drafted and what the deploy job published, each file with its size and digest', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      yield* workflowRun(world, configFile, 'run-1');

      const summary = yield* summaryOf(world, 'run-1');
      const files = ['  - schema.json: 1 KiB, no digest recorded, uploaded by github-actions[bot]', '  - widgets-1.3.0.tar.gz: 1 KiB, no digest recorded, uploaded by github-actions[bot]'];
      assert.include(summary, Array.join(['- @acme/widgets 1.3.0: tagged widgets@1.3.0 with a draft GitHub Release of its files, which the deploy job publishes.', ...files], '\n'));
      assert.include(summary, Array.join(['- @acme/widgets 1.3.0: released into prod, its GitHub Release on widgets@1.3.0 published.', ...files], '\n'));
    });
  });

  it.effect('releases files beside the npm package of another workspace of the Project, neither waiting for the other', () => {
    return Effect.gen(function* () {
      const configFile = yield* filesRepository('1.3.0', SHARED_CONFIG);
      const world = yield* makeWorld();

      const exit = yield* workflowRun(world, configFile, 'run-1');

      const facts = yield* factsOf(world);
      const { deployments, releases } = yield* shownFiles(world);
      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(releases, {
        'gadgets@2.0.0': 'draft with acme-gadgets-2.0.0.tgz',
        'widgets@1.3.0': 'published with schema.json',
      });
      assert.sameMembers(deployments, ['1.3.0: success < in_progress', '2.0.0: pending']);
      assert.sameMembers(Array.map(facts.deployments, Struct.get('environment')), ['widgets/downloads', 'widgets/prod']);
    });
  });

  it.effect.each<{
    readonly artifacts: readonly BuiltArtifact[];
    readonly failure: string;
    readonly title: string;
  }>([
    {
      artifacts: [],
      failure: 'ArtifactMissing',
      title: 'the build job made no file',
    },
    {
      artifacts: [FOREIGN_FILE],
      failure: 'ArtifactMismatch',
      title: 'a file was built from another commit',
    },
  ])('fails the release job with nothing tagged where $title', ({ artifacts, failure }) => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      const exit = yield* releaseJob(
        {
          configFlag: configFile,
          event: PUSH_TO_MAIN,
        },
        artifacts,
      ).pipe(inJob(world, 'run-1'), Effect.exit);

      const writes = yield* writesOf(world);
      assert.deepStrictEqual(failureTag(exit), Option.some(failure));
      assert.strictEqual(writes, 0);
    });
  });

  it.effect('leaves a version alone that was published before its workspace had the target', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* filesProject;

      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          releases: [
            {
              assets: [attachedAsset(7, 'notes.txt')],
              body: '',
              draft: false,
              id: 7,
              name: 'widgets@1.3.0',
              prerelease: false,
              tag: 'widgets@1.3.0',
            },
          ],
          tags: {
            'widgets@1.3.0': RELEASED_COMMIT,
          },
        });
      });

      const writes = yield* writesDuring(world, workflowRun(world, configFile, 'run-1'));

      assert.strictEqual(writes, 0);
    });
  });
});
