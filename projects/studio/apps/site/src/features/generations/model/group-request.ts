import { Array, pipe, Result, Schema, String } from 'effect';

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
 * The most images a group keeps, those that were deleted not counted: a request that would pass it is refused whole,
 * before it submits anything, and the claim of a member refuses to pass it when requests race.
 */
export const MAX_GROUP_MEMBERS = 500;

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
 * Fails with the refusal of a group that keeps {@link MAX_GROUP_MEMBERS} images already.
 */
export const groupFull = () => {
  return ValidationError.make({
    message: `A group keeps at most ${MAX_GROUP_MEMBERS} images: start another group for more`,
  });
};

/**
 * Fails when the images a request still adds would leave the group, whose `memberCount` images were not deleted, with
 * more than {@link MAX_GROUP_MEMBERS}; a request whose images have all joined adds none and passes, so repeating it
 * still answers the group.
 */
export const requireRoomInGroup = (memberCount: number, additions: number): Result.Result<void, ValidationError> => {
  if (additions > 0 && memberCount + additions > MAX_GROUP_MEMBERS) {
    return Result.fail(groupFull());
  }

  return Result.void;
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
