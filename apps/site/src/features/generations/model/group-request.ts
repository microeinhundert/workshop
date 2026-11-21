import { Result, Schema, String } from 'effect';

import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Largest group a single request may ask for, bounding paid BFL submissions per request ID.
 */
export const MAX_GROUP_COUNT = 50;

/**
 * Request ID prefix reserved for group members, so they can only be submitted through their group.
 */
export const GROUP_MEMBER_PREFIX = 'bgi_';

/**
 * Whether a requested group size is a whole number within the allowed range.
 */
const isGroupCount = Schema.is(
  Schema.Int.check(
    Schema.isBetween({
      maximum: MAX_GROUP_COUNT,
      minimum: 1,
    }),
  ),
);

/**
 * Fails unless the requested group size is a whole number within the allowed range.
 */
export const requireGroupCount = (count: number): Result.Result<number, ValidationError> => {
  if (!isGroupCount(count)) {
    return Result.fail(
      ValidationError.make({
        message: `Bulk count must be an integer from 1 to ${MAX_GROUP_COUNT}`,
      }),
    );
  }

  return Result.succeed(count);
};

/**
 * Fails when a request ID outside a group uses the prefix reserved for group members.
 */
export const requireUnreservedRequestId = (ref: GenerationRef): Result.Result<void, ValidationError> => {
  if (String.startsWith(GROUP_MEMBER_PREFIX)(ref.requestId)) {
    return Result.fail(
      ValidationError.make({
        message: 'Bulk member IDs are reserved; resume submission through the original group',
      }),
    );
  }

  return Result.void;
};
