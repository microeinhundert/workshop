import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { requireWritten, SAVE_OUTCOME, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generation } from '#tests/helpers/generation-records.ts';

describe('Save outcome', () => {
  it('fails a refused save as not found', () => {
    const outcome = SAVE_OUTCOME.Deleted({
      tombstone: generation('Deleted'),
    });

    const written = requireWritten(outcome);

    assertFailure(
      written,
      NotFoundError.make({
        message: 'Generation deleted',
      }),
    );
  });

  it('accepts a written save', () => {
    const written = requireWritten(WRITTEN);

    assertSuccess(written, undefined);
  });
});
