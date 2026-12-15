import { Array, Effect, Struct } from 'effect';

import { Generation } from '#src/features/generations/model/generation.ts';
import type { ListedMember } from '#src/features/generations/model/listed-member.ts';
import { type GenerationRef, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';

/**
 * A member that joins the group of the listed one, under the given request id.
 */
export const joining = (listed: ListedMember, requestId: string) => {
  return Generation.make({
    ...Struct.pick(listed, ['created', 'draftId', 'groupId', 'origin', 'resolution', 'status']),
    requestId: RequestIdSchema.make(requestId),
  });
};

/**
 * Claims members of the group until it keeps the given number of images, the first one included.
 */
export const seedMembers = Effect.fn('seedMembers')(function* (ref: GenerationRef, total: number) {
  const { ports } = yield* ApplicationFixture;
  const members = yield* ports.groupMemberships.members(ref);
  const first = yield* Effect.fromOption(Array.head(members));

  yield* Effect.forEach(
    Array.range(2, total),
    (index) => {
      return ports.generations.claim(joining(first, `seeded-${index}`));
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});
