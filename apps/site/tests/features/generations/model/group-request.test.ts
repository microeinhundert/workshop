import { describe, it } from '@effect/vitest';
import { Result, Schema, String } from 'effect';

import { requireGroupCount, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import { generationRef } from '#tests/helpers/addresses.ts';

/**
 * Requested group sizes around the allowed range, whole or not.
 */
const RequestedCount = Schema.Finite.check(
  Schema.isBetween({
    maximum: 60,
    minimum: -10,
  }),
);

/**
 * Request IDs a generation outside a group can use, with or without the reserved member prefix.
 */
const RequestId = Schema.String.check(Schema.isPattern(/^(bgi_)?[a-zA-Z0-9_-]{1,40}$/u));

describe('Group requests', () => {
  it.prop(
    'accepts exactly the whole group sizes from 1 to 50',
    {
      count: RequestedCount,
    },
    ({ count }) => {
      return Result.isSuccess(requireGroupCount(count)) === (Number.isInteger(count) && count >= 1 && count <= 50);
    },
  );

  it.prop(
    'reserves the member prefix for request IDs inside a group',
    {
      requestId: RequestId,
    },
    ({ requestId }) => {
      return Result.isFailure(requireUnreservedRequestId(generationRef('draft', requestId))) === String.startsWith('bgi_')(requestId);
    },
  );
});
