import { type Option, Result } from 'effect';

import { generationDeleted } from '#src/features/generations/model/generation-deleted.ts';
import { type GenerationRecord, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * Fails with a not-found error when no generation record exists for the request.
 */
export const requireGeneration = (value: Option.Option<GenerationRecord>, message = 'Job not found'): Result.Result<GenerationRecord, NotFoundError> => {
  return Result.fromOption(value, () => {
    return NotFoundError.make({
      message,
    });
  });
};

/**
 * Fails unless a stored record exists and is an individual generation.
 */
export const requireStoredGeneration = (found: Option.Option<GenerationRecord>) => {
  return Result.flatMap(requireGeneration(found), requireSingleGeneration);
};

/**
 * Fails with a not-found error when the record is deleted, so tombstones never leak to callers.
 */
export const requireVisibleGeneration = (value: GenerationRecord): Result.Result<GenerationRecord, NotFoundError> => {
  if (value.isDeleted) {
    return Result.fail(
      generationDeleted(),
    );
  }

  return Result.succeed(value);
};
