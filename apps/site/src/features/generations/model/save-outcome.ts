import { Data, Result } from 'effect';

import type { GenerationRecord } from '#src/features/generations/model/generation-record.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * What saving a generation record did: it was written, or it was refused because the stored record is a deletion
 * tombstone, which the outcome carries so callers need not read it again. A `Data.TaggedEnum`, not a Schema union: it
 * is never encoded, and a Schema constructor would rebuild a generation tombstone as the group class its fields also
 * satisfy.
 */
export type SaveOutcome = Data.TaggedEnum<{
  readonly Deleted: {
    readonly tombstone: GenerationRecord;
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
 * Fails with a not-found error unless the save was written, so a record deleted meanwhile ends the operation.
 */
export const requireWritten = SAVE_OUTCOME.$match({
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
