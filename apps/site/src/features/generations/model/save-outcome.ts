import { Option, Result, Schema } from 'effect';

import { type GenerationRecord, GenerationRecordSchema } from '#src/features/generations/model/generation-record.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * What saving a generation record did: it was written, or it was refused because the stored record is a deletion
 * tombstone, which the outcome carries so callers need not read it again.
 */
export const SaveOutcomeSchema = Schema.TaggedUnion({
  Deleted: {
    tombstone: GenerationRecordSchema,
  },
  Written: {},
});

/**
 * What saving a generation record did.
 */
export type SaveOutcome = typeof SaveOutcomeSchema.Type;

/**
 * The outcome of a save that replaced the stored record.
 */
export const WRITTEN = SaveOutcomeSchema.cases.Written.make({});

/**
 * The outcome that refuses replacing the stored record with a candidate, or none when the candidate may replace it.
 * A deleted record is never overwritten by a live one; another tombstone may replace it.
 */
export const refusedSave = (stored: Option.Option<GenerationRecord>, candidate: GenerationRecord): Option.Option<SaveOutcome> => {
  return Option.flatMap(stored, (current) => {
    if (!current.isDeleted || candidate.isDeleted) {
      return Option.none();
    }

    return Option.some(
      SaveOutcomeSchema.cases.Deleted.make({
        tombstone: current,
      }),
    );
  });
};

/**
 * Fails with a not-found error unless the save was written, so a record deleted meanwhile ends the operation.
 */
export const requireWritten = SaveOutcomeSchema.match({
  Deleted: (): Result.Result<void, NotFoundError> => {
    return Result.fail(
      NotFoundError.make({
        message: 'Generation deleted',
      }),
    );
  },
  Written: (): Result.Result<void, NotFoundError> => {
    return Result.void;
  },
});
