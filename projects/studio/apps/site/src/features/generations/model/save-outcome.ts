import { Data, Result } from 'effect';

import { generationDeleted } from '#src/features/generations/model/generation-deleted.ts';
import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * What saving a generation record did: it was written, or it was refused because no record exists under its key, the
 * stored record is a deletion tombstone, or the stored record is one the saved record may not follow (a finished or
 * failed generation, `predecessorsOf`), which the outcome carries so callers need not read it again. A
 * `Data.TaggedEnum`, not a Schema union: it is never encoded, and a Schema constructor would rebuild a generation
 * tombstone as the group class its fields also satisfy.
 */
export type SaveOutcome = Data.TaggedEnum<{
  readonly Deleted: {
    readonly tombstone: GenerationRecord;
  };
  readonly Kept: {
    readonly stored: GenerationRecord;
  };
  readonly Missing: {
    readonly [Key in never]: never;
  };
  readonly Written: {
    readonly [Key in never]: never;
  };
}>;

/**
 * Constructors and matchers of {@link SaveOutcome}.
 */
export const SAVE_OUTCOME = Data.taggedEnum<SaveOutcome>();

/**
 * The outcome of a save that replaced the stored record.
 */
export const WRITTEN = SAVE_OUTCOME.Written();

/**
 * The outcome of a save that found no record under the key: a save creates none, so a record erased meanwhile stays
 * gone.
 */
export const MISSING = SAVE_OUTCOME.Missing();

/**
 * The record that stands after a save, and whether that save wrote it. Only a save that wrote its record made the
 * change, so only it announces the change or cleans up after it.
 */
export interface StandingRecord<Stored extends GenerationRecord = GenerationRecord> {
  readonly isWritten: boolean;
  readonly record: Stored;
}

/**
 * The record that stands after a save of the given one: that record once written, or the stored one the save kept.
 * Fails with a not-found error when the record was deleted or erased meanwhile, which ends the operation that would
 * have revived it.
 */
export const storedAfter = (saved: GenerationRecord) => {
  return SAVE_OUTCOME.$match({
    Deleted: (): Result.Result<StandingRecord, NotFoundError> => {
      return Result.fail(generationDeleted());
    },
    Kept: ({ stored }): Result.Result<StandingRecord, NotFoundError> => {
      return Result.succeed({
        isWritten: false,
        record: stored,
      });
    },
    Missing: (): Result.Result<StandingRecord, NotFoundError> => {
      return Result.fail(
        NotFoundError.make({
          message: 'Job not found',
        }),
      );
    },
    Written: (): Result.Result<StandingRecord, NotFoundError> => {
      return Result.succeed({
        isWritten: true,
        record: saved,
      });
    },
  });
};
