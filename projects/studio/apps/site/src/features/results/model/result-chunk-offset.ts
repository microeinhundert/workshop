import { Result, Schema } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Size of one `compose_result_chunk` slice; its base64 form stays well below tool response limits.
 */
export const CHUNK_BYTES = 49_152;

/**
 * Whether a chunk offset is a non-negative safe integer.
 */
const isChunkOffset = Schema.is(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)));

/**
 * Fails unless a chunk offset is a non-negative safe integer.
 */
export const requireChunkOffset = (offset: number): Result.Result<void, ValidationError> => {
  if (!isChunkOffset(offset)) {
    return Result.fail(
      ValidationError.make({
        message: 'Invalid download offset',
      }),
    );
  }

  return Result.void;
};
