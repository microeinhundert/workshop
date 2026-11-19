import { describe, it } from '@effect/vitest';
import { Option, Result, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { generation } from '#tests/helpers/generation-records.ts';
import { GenerationStatusSchema } from '@/features/generations/model/generation-status';
import { refusedSave, requireWritten, SaveOutcomeSchema, WRITTEN } from '@/features/generations/model/save-outcome';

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
  it.prop('refuses exactly the saves that would revive a tombstone', { candidate: GenerationStatusSchema, stored: StoredStatus }, ({ candidate, stored }) => {
    const isRefused = Option.isSome(refusedSave(storedRecord(stored), generation(candidate)));

    return isRefused === (stored === 'Deleted' && candidate !== 'Deleted');
  });

  it('carries the tombstone that refused the save', () => {
    const tombstone = generation('Deleted');
    const refusal = refusedSave(Option.some(tombstone), generation('Ready'));

    expect(refusal).toStrictEqual(Option.some(SaveOutcomeSchema.cases.Deleted.make({ tombstone })));
  });

  it('fails a refused save as not found', () => {
    const outcome = SaveOutcomeSchema.cases.Deleted.make({ tombstone: generation('Deleted') });

    expect(Result.isFailure(requireWritten(outcome))).toBe(true);
  });

  it('accepts a written save', () => {
    expect(Result.isSuccess(requireWritten(WRITTEN))).toBe(true);
  });
});
