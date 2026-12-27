import { assert, describe, it } from '@effect/vitest';
import { Option, Struct } from 'effect';

import type { FileRelease } from '#src/features/plan/model/files-plan.ts';
import { jobMatrices } from '#src/features/steps/model/job-matrices.ts';
import { FILE_RELEASE, publicationOf } from '#tests/helpers/observed-files.ts';
import { planOf } from '#tests/helpers/observed-widgets.ts';

describe('Job matrices of files', () => {
  it('build, release and deploy files, publishing nothing to a registry', () => {
    const matrices = jobMatrices(
      {
        ...planOf(),
        fileReleases: [FILE_RELEASE],
      },
      {},
      Option.none(),
    );

    assert.deepStrictEqual(matrices, {
      deploy: [
        {
          lane: 'prod',
          target: '@acme/widgets',
        },
      ],
      pages: [],
      publish: [],
      releases: true,
      releaseSecret: '',
    });
  });

  it.each<{
    readonly builds: boolean;
    readonly release: FileRelease;
    readonly title: string;
  }>([
    {
      builds: false,
      release: {
        ...FILE_RELEASE,
        awaited: ['widgets-1.3.0.tar.gz'],
        drafted: true,
        files: [],
      },
      title: 'only deploy where the draft lacks nothing but a person’s file',
    },
    {
      builds: false,
      release: {
        ...FILE_RELEASE,
        drafted: true,
        files: [],
        npmPublished: false,
      },
      title: 'only deploy where the draft waits for npm alone',
    },
    {
      builds: true,
      release: {
        ...FILE_RELEASE,
        awaited: ['widgets-1.3.0.tar.gz'],
        files: [],
      },
      title: 'build and release where a version of a person’s files alone has no draft yet',
    },
    {
      builds: true,
      release: {
        ...FILE_RELEASE,
        drafted: true,
        files: ['schema.json'],
      },
      title: 'build and release where the draft lacks a file of the workflow',
    },
  ])('$title', ({ builds, release }) => {
    const { deploy, releases } = jobMatrices(
      {
        ...planOf(),
        fileReleases: [release],
      },
      {},
      Option.none(),
    );

    assert.deepStrictEqual(deploy, [
      {
        lane: 'prod',
        target: '@acme/widgets',
      },
    ]);
    assert.strictEqual(releases, builds);
  });

  it('only deploy where complete drafts are published and rejected ones deleted, building nothing', () => {
    const matrices = jobMatrices(
      {
        ...planOf(),
        filePublications: [publicationOf('1.2.0')],
        rejectedFiles: [
          {
            ...Struct.omit(publicationOf('1.1.0'), ['files']),
            lane: 'next',
          },
        ],
      },
      {},
      Option.none(),
    );

    assert.deepStrictEqual(matrices, {
      deploy: [
        {
          lane: 'next',
          target: '@acme/widgets',
        },
        {
          lane: 'prod',
          target: '@acme/widgets',
        },
      ],
      pages: [],
      publish: [],
      releases: false,
      releaseSecret: '',
    });
  });
});
