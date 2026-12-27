import { assert, describe, it } from '@effect/vitest';
import { Option, Struct } from 'effect';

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
