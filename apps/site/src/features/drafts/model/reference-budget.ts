import { ByteSize, Result } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Combined size limit of all reference images sent with one generation.
 */
const MAX_REFERENCE_SIZE = ByteSize.mebibytes(20);

/**
 * Fails when the combined size of the reference images exceeds the budget.
 */
export const requireReferenceBudget = (bytes: number): Result.Result<void, ValidationError> => {
  if (ByteSize.isGreaterThan(ByteSize.bytes(bytes), MAX_REFERENCE_SIZE)) {
    return Result.fail(
      ValidationError.make({
        message: 'Combined reference images must be at most 20 MiB; use smaller images or remove an optional reference',
      }),
    );
  }

  return Result.void;
};
