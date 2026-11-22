import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { deletionReportLines, KEY_SAMPLE_SIZE } from '#src/app/r2-copy/model/r2-deletion-report.ts';

describe('R2 deletion report', () => {
  it('prints the records per kind, their total and a sample of the first keys', () => {
    const keys = Array.map(Array.range(1, KEY_SAMPLE_SIZE + 2), (index) => {
      return `users/alice/drafts/draft-${index}`;
    });

    const lines = deletionReportLines(
      {
        counts: {
          credentials: 1,
          drafts: KEY_SAMPLE_SIZE + 2,
          jobs: 0,
          previewDimensions: 0,
        },
        keys,
      },
      'matched',
    );

    assert.deepStrictEqual(lines, [
      'matched credentials: 1',
      `matched drafts: ${KEY_SAMPLE_SIZE + 2}`,
      'matched jobs: 0',
      'matched previewDimensions: 0',
      `matched total: ${KEY_SAMPLE_SIZE + 3}`,
      ...Array.map(Array.take(keys, KEY_SAMPLE_SIZE), (key) => {
        return `sample ${key}`;
      }),
    ]);
  });
});
