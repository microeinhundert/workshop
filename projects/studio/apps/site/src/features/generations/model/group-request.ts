import { Array, Option, pipe, Result, Schema, String } from 'effect';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import { GroupRequestCountSchema, MAX_GROUP_REQUEST_COUNT } from '#src/features/drafts/model/group-request-count.ts';
import { type DraftId, type GenerationRef, type RequestId, requireGenerationRef } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Request ID prefix reserved for the images a group request adds, so they can only be submitted through that request.
 */
const GROUP_MEMBER_PREFIX = 'grp_';

/**
 * Digits of a member's position in the request ID of the image a group request adds, so a request's images sort in
 * order.
 */
const POSITION_DIGITS = 2;

/**
 * A request that adds images to a group: the request ID it is called with, which repeating the request reuses, and
 * how many images it adds.
 */
export interface GroupRequest {
  readonly count: number;
  readonly requestId: RequestId;
}

/**
 * Whether a requested number of images is a whole number within the allowed range.
 */
const isGroupRequestCount = Schema.is(GroupRequestCountSchema);

/**
 * Fails unless the requested number of images is a whole number within the allowed range.
 */
export const requireGroupRequestCount = (count: number): Result.Result<number, ValidationError> => {
  if (!isGroupRequestCount(count)) {
    return Result.fail(
      ValidationError.make({
        message: `Group count must be an integer from 1 to ${MAX_GROUP_REQUEST_COUNT}`,
      }),
    );
  }

  return Result.succeed(count);
};

/**
 * Fails when a caller's request ID uses the prefix reserved for the images a group request adds.
 */
export const requireUnreservedRequestId = (ref: GenerationRef): Result.Result<void, ValidationError> => {
  if (pipe(ref.requestId, String.startsWith(GROUP_MEMBER_PREFIX))) {
    return Result.fail(
      ValidationError.make({
        message: 'Group member IDs are reserved; resume submission through the original group request',
      }),
    );
  }

  return Result.void;
};

/**
 * Fails when a group would start from an automatic correction draft, which corrects one image at a time.
 */
export const requireUncorrectedGroupDraft = (composition: Pick<Composition, 'correction'>): Result.Result<void, ValidationError> => {
  if (Option.isSome(composition.correction)) {
    return Result.fail(
      ValidationError.make({
        message: 'A correction generates one image; submit it with compose_generate',
      }),
    );
  }

  return Result.void;
};

/**
 * The references of the images a group request adds, in order. Each derives from its position and the digest of the
 * group's and the request's IDs, so repeating the request names the same images and pays for none twice.
 */
export const requireGroupRequestMembers = (draftId: DraftId, requestDigest: string, count: number) => {
  return Result.all(
    Array.makeBy(count, (index) => {
      const position = pipe(`${index + 1}`, String.padStart(POSITION_DIGITS, '0'));

      return requireGenerationRef({
        draftId,
        requestId: `${GROUP_MEMBER_PREFIX}${requestDigest}_${position}`,
      });
    }),
  );
};
