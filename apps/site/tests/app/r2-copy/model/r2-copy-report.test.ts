import { assert, describe, it } from '@effect/vitest';

import { copyReportLines } from '#src/app/r2-copy/model/r2-copy-report.ts';

describe('R2 copy report', () => {
  it('prints the records copied per type, then every unconvertible record with its reason', () => {
    const lines = copyReportLines({
      copied: {
        credentials: 1,
        drafts: 2,
        generations: 5,
        groups: 1,
        previewDimensions: 3,
      },
      isDone: true,
      unconvertible: [
        {
          key: 'users/alice/jobs/draft/broken',
          reason: 'Its content is not JSON',
        },
      ],
    });

    assert.deepStrictEqual(lines, [
      'copied credentials: 1',
      'copied drafts: 2',
      'copied generations: 5',
      'copied groups: 1',
      'copied previewDimensions: 3',
      'unconvertible records: 1',
      'unconvertible users/alice/jobs/draft/broken: Its content is not JSON',
    ]);
  });
});
