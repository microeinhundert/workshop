import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, HashSet, Number, pipe, Result, Schema, String } from 'effect';

import { MAX_GROUP_MEMBERS, requireGroupRequestCount, requireGroupRequestMembers, requireRoomInGroup, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import { DraftIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * Requested image counts around the allowed range, whole or not.
 */
const RequestedCount = Schema.Finite.check(
  Schema.isBetween({
    maximum: 60,
    minimum: -10,
  }),
);

/**
 * Request IDs a caller can use, with or without the prefix reserved for the images of a group request.
 */
const RequestId = Schema.String.check(Schema.isPattern(/^(grp_)?[a-zA-Z0-9_-]{1,40}$/u));

/**
 * The SHA-256 digest of a group request, as lowercase hex.
 */
const DIGEST = pipe('a', String.repeat(64));

/**
 * The draft the group belongs to.
 */
const DRAFT = DraftIdSchema.make('draft');

/**
 * Whether a number is within the sizes a group request may have.
 */
const isGroupSize = (count: number) => {
  return Number.between(count, {
    maximum: 50,
    minimum: 1,
  });
};

/**
 * How many members a group may have, and how many images a request may still add to it.
 */
const GroupSize = Schema.Int.check(
  Schema.isBetween({
    maximum: 600,
    minimum: 0,
  }),
);

describe('Group requests', () => {
  it.prop(
    'has room for the images a request still adds exactly while the group stays within the most it keeps',
    {
      additions: GroupSize,
      members: GroupSize,
    },
    ({ additions, members }) => {
      return Result.isSuccess(requireRoomInGroup(members, additions)) === (additions === 0 || members + additions <= MAX_GROUP_MEMBERS);
    },
  );

  it.prop(
    'accepts exactly the whole image counts from 1 to 50',
    {
      count: RequestedCount,
    },
    ({ count }) => {
      return Result.isSuccess(requireGroupRequestCount(count)) === (Schema.is(Schema.Int)(count) && isGroupSize(count));
    },
  );

  it.prop(
    'reserves the member prefix for the images of a group request',
    {
      requestId: RequestId,
    },
    ({ requestId }) => {
      return Result.isFailure(requireUnreservedRequestId(generationRef('draft', requestId))) === pipe(requestId, String.startsWith('grp_'));
    },
  );

  it.effect('names as many distinct images as the request asks for, in the draft of the group', () => {
    return Effect.gen(function* () {
      const members = yield* Effect.fromResult(requireGroupRequestMembers(DRAFT, DIGEST, 50));

      const distinct = HashSet.fromIterable(
        Array.map(members, (member) => {
          return member.requestId;
        }),
      );

      assert.strictEqual(HashSet.size(distinct), 50);
      assert.isTrue(
        Array.every(members, (member) => {
          return member.draftId === DRAFT;
        }),
      );
    });
  });

  it.effect('names the images of a request so they sort in request order', () => {
    return Effect.gen(function* () {
      const members = yield* Effect.fromResult(requireGroupRequestMembers(DRAFT, DIGEST, 12));

      const requestIds = Array.map(members, (member) => {
        return member.requestId;
      });

      assert.deepStrictEqual(Array.sort(requestIds, String.Order), requestIds);
    });
  });

  it('names the same images when the same request is made again', () => {
    assert.deepStrictEqual(requireGroupRequestMembers(DRAFT, DIGEST, 3), requireGroupRequestMembers(DRAFT, DIGEST, 3));
  });
});
