import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { MISSING, SAVE_OUTCOME, storedAfter, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generation } from '#tests/helpers/generation-records.ts';

describe('Save outcome', () => {
  it('fails a save over a tombstone as not found', () => {
    const outcome = SAVE_OUTCOME.Deleted({
      tombstone: generation('Deleted'),
    });

    const stored = storedAfter(generation('Pending'))(outcome);

    assertFailure(
      stored,
      NotFoundError.make({
        message: 'Generation deleted',
      }),
    );
  });

  it('fails a save that found no record as not found', () => {
    const stored = storedAfter(generation('Pending'))(MISSING);

    assertFailure(
      stored,
      NotFoundError.make({
        message: 'Job not found',
      }),
    );
  });

  it('answers the saved record as written after a written save', () => {
    const saved = generation('Pending');

    const stored = storedAfter(saved)(WRITTEN);

    assertSuccess(stored, {
      isWritten: true,
      record: saved,
    });
  });

  it('answers the stored record as not written after a save that kept it', () => {
    const kept = generation('Ready');

    const stored = storedAfter(generation('Generating'))(
      SAVE_OUTCOME.Kept({
        stored: kept,
      }),
    );

    assertSuccess(stored, {
      isWritten: false,
      record: kept,
    });
  });
});
