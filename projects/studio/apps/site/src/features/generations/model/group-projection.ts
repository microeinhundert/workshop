import { Array, type DateTime, Option, Schema, Struct } from 'effect';

import { type GenerationStatusSchema, isSubmissionLost } from '#src/features/generations/model/generation-status.ts';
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
 * The projection a group's record saves: what its card shows, and when each member that was still `Submitting` when
 * it was projected was created, so the card can count one whose submission has since lost its outcome as needing
 * attention (`standingProjection`).
 */
export const SavedProjectionSchema = Schema.Struct({
  ...GroupProjectionSchema.fields,
  submittedAt: Schema.Array(Schema.DateTimeUtcFromString),
});

/**
 * The projection a group's record saves.
 */
type SavedProjection = typeof SavedProjectionSchema.Type;

/**
 * Whether two group records save the same projection; a deleted group saves none.
 */
export const isSameSavedProjection = Schema.toEquivalence(Schema.UndefinedOr(SavedProjectionSchema));

/**
 * A member as the projection reads it: its request id, its status, when it was created and whether its image is ready.
 */
interface ProjectedMember {
  readonly created: DateTime.Utc;
  readonly isReady: boolean;
  readonly requestId: RequestId;
  readonly status: typeof GenerationStatusSchema.Type;
}

/**
 * The first ready member, whose image represents the group in listings, or none while none is ready.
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

/**
 * Projects a group's members, given in the order they were created, into the projection its record saves.
 */
export const saveProjection = (members: readonly ProjectedMember[]): SavedProjection => {
  const submitting = Array.filter(members, (member) => {
    return member.status === 'Submitting';
  });

  return {
    ...projectMembers(members),
    submittedAt: Array.map(submitting, Struct.get('created')),
  };
};

/**
 * What a group's card shows at a time from the projection its record saved: a member that was still `Submitting` and
 * has since outlived the longest a submission takes counts as of unknown outcome instead of active.
 */
export const standingProjection = ({ submittedAt, ...projection }: SavedProjection, now: DateTime.Utc): GroupProjection => {
  const lost = Array.countBy(submittedAt, (created) => {
    return isSubmissionLost(created, now);
  });

  const counts = {
    ...projection.counts,
    active: projection.counts.active - lost,
    unknown: projection.counts.unknown + lost,
  };

  return {
    ...projection,
    counts,
    status: groupStatus(counts),
  };
};
