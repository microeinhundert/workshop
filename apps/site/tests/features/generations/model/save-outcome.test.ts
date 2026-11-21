import { describe, it } from '@effect/vitest';
import { assertFailure, assertSome, assertSuccess } from '@effect/vitest/utils';
import { Option, Schema } from 'effect';

import { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { refusedSave, requireWritten, SaveOutcomeSchema, WRITTEN } from '#src/features/generations/model/save-outcome.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';
import { generation } from '#tests/helpers/generation-records.ts';

/**
 * The stored status of a record, or `null` when nothing is stored yet.
 */
const StoredStatus = Schema.NullOr(GenerationStatusSchema);

/**
 * The record stored with the given status, or none when the status is `null`.
 */
const storedRecord = (status: typeof StoredStatus.Type) => {
  return Option.map(Option.fromNullOr(status), generation);
};

describe('Record replacement', () => {
  it.prop(
    'refuses exactly the saves that would revive a tombstone',
    {
      candidate: GenerationStatusSchema,
      stored: StoredStatus,
    },
    ({ candidate, stored }) => {
      const isRefused = Option.isSome(refusedSave(storedRecord(stored), generation(candidate)));

      return isRefused === (stored === 'Deleted' && candidate !== 'Deleted');
    },
  );

  it('carries the tombstone that refused the save', () => {
    const tombstone = generation('Deleted');

    const refusal = refusedSave(Option.some(tombstone), generation('Ready'));

    assertSome(
      refusal,
      SaveOutcomeSchema.cases.Deleted.make({
        tombstone,
      }),
    );
  });

  it('fails a refused save as not found', () => {
    const outcome = SaveOutcomeSchema.cases.Deleted.make({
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
