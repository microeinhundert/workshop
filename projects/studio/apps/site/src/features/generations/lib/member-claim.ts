import { Effect } from 'effect';

import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * The record a submission claims, for the place in its group a member joins; an individual generation joins none.
 */
export type MemberRecord = (membership: GroupMembership | undefined) => Generation;

/**
 * The outcome of claiming a member's record: the record as this caller tried to claim it and whether it won the claim.
 */
export interface RecordClaim {
  readonly generation: Generation;
  readonly isClaimed: boolean;
}

/**
 * Claims a submission's record, a member's together with its place in its group, so no group gains or loses a place
 * without the record claimed into it.
 */
export type MemberClaim = (record: MemberRecord) => Effect.Effect<RecordClaim, StudioFailure, Compositions | Generations | GroupMemberships>;

/**
 * Claims a record with nothing else to write: a member's in a group that already stands, or an individual
 * generation's.
 */
export const claimIn = (membership: GroupMembership | undefined): MemberClaim => {
  return Effect.fnUntraced(function* (record) {
    const generation = record(membership);
    const generations = yield* Generations;
    const isClaimed = yield* generations.claim(generation);

    return {
      generation,
      isClaimed,
    };
  });
};
