import { assert, describe, it } from '@effect/vitest';
import { Option, Struct } from 'effect';

import { scopedPlan } from '#src/features/steps/model/job-scope.ts';
import { FILE_RELEASE, publicationOf } from '#tests/helpers/observed-files.ts';
import { planOf } from '#tests/helpers/observed-widgets.ts';
import { waitingArchive } from '#tests/helpers/person-files.ts';

/**
 * The deploy job of `@acme/widgets` in `prod`.
 */
const WIDGETS_PROD = {
  lane: Option.some('prod'),
  target: Option.some('@acme/widgets'),
};

/**
 * The rejected `@acme/widgets` 1.1.0 with a draft to delete.
 */
const REJECTED = Struct.omit(publicationOf('1.1.0'), ['files']);

describe('Job scope', () => {
  it('leaves a deploy job only the files of its own target and lane', () => {
    const plan = {
      ...planOf(),
      filePublications: [
        publicationOf('1.2.0'),
        {
          ...publicationOf('1.2.0'),
          workspace: '@acme/gadgets',
        },
      ],
      fileReleases: [
        FILE_RELEASE,
        {
          ...FILE_RELEASE,
          lane: 'next',
        },
      ],
      rejectedFiles: [
        REJECTED,
        {
          ...REJECTED,
          lane: 'next',
        },
      ],
      waitingFiles: [
        waitingArchive('1.2.0'),
        {
          ...waitingArchive('1.2.0'),
          workspace: '@acme/gadgets',
        },
      ],
    };

    assert.deepStrictEqual(scopedPlan(plan, WIDGETS_PROD), {
      ...planOf(),
      filePublications: [publicationOf('1.2.0')],
      fileReleases: [FILE_RELEASE],
      rejectedFiles: [REJECTED],
      waitingFiles: [waitingArchive('1.2.0')],
    });
  });
});
