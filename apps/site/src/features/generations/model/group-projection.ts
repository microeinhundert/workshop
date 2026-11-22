import { Array, Option, Schema, Struct } from 'effect';

import type { GenerationStatusSchema } from '#src/features/generations/model/generation-status.ts';
import { GroupCountsSchema } from '#src/features/generations/model/group-counts.ts';
import { countStatuses, groupStatus, GroupStatusSchema } from '#src/features/generations/model/group-status.ts';
import { type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * What a group's card shows of its members: how many there are, how many are in each state, the member whose image
 * covers the group and the status they add up to.
 */
export const GroupProjectionSchema = Schema.Struct({
  count: Schema.Int,
  counts: GroupCountsSchema,
  coverRequestId: Schema.OptionFromOptionalKey(RequestIdSchema),
  status: GroupStatusSchema,
});

/**
 * What a group's card shows of its members.
 */
export type GroupProjection = typeof GroupProjectionSchema.Type;

/**
 * A member as the projection reads it: its request id, its status and whether its image is ready.
 */
interface ProjectedMember {
  readonly isReady: boolean;
  readonly requestId: RequestId;
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * The first ready member, whose image represents the group in the gallery, or none while none is ready.
 */
const firstReadyRequestId = (members: readonly ProjectedMember[]) => {
  return Array.findFirst(members, (member) => {
    return member.isReady;
  }).pipe(Option.map(Struct.get('requestId')));
};

/**
 * Projects a group's members, given in the order they were created, into what its card shows.
 */
export const projectMembers = (members: readonly ProjectedMember[]): GroupProjection => {
  const counts = countStatuses(members);

  return {
    count: Array.length(members),
    counts,
    coverRequestId: firstReadyRequestId(members),
    status: groupStatus(counts),
  };
};
