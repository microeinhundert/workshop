import { Array, Function, Option, pipe } from 'effect';

import type { GenerationGroup, GroupMemberJobs } from '#src/features/generations/model/generation-group.ts';
import { isGenerationPending } from '#src/features/generations/model/generation-status.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';

/**
 * Most members submitted or polled per call, keeping each request short while clients resume the rest.
 */
const GROUP_WORK_PER_CALL = 3;

/**
 * A group member with its position and its generation, absent while it was not submitted yet.
 */
export interface GroupMember {
  readonly index: number;
  readonly job: Option.Option<Generation>;
  readonly ref: GenerationRef;
}

/**
 * Pairs each member reference with its position and loaded generation.
 */
const groupMembers = (group: GenerationGroup, jobs: GroupMemberJobs): readonly GroupMember[] => {
  return Array.map(group.memberRefs, (ref, index) => {
    return {
      index,
      job: Option.flatten(Array.get(jobs, index)),
      ref,
    };
  });
};

/**
 * Picks the next slice of members that were not submitted yet, in member order.
 */
export const unsubmittedSlice = (group: GenerationGroup, jobs: GroupMemberJobs) => {
  return pipe(
    groupMembers(group, jobs),
    Array.filter((member) => {
      return Option.isNone(member.job);
    }),
    Array.take(GROUP_WORK_PER_CALL),
  );
};

/**
 * Picks the next slice of pending members, starting at the cursor and wrapping around the group.
 */
export const pendingSlice = (group: GenerationGroup, jobs: GroupMemberJobs, cursor: number) => {
  return pipe(
    Array.rotate(groupMembers(group, jobs), -cursor),
    Array.filter((member) => {
      return Option.exists(member.job, (job) => {
        return isGenerationPending(job.status);
      });
    }),
    Array.take(GROUP_WORK_PER_CALL),
  );
};

/**
 * Where the next poll should start: right after the last member checked, wrapping around the group, so
 * repeated polls cycle fairly through all members.
 */
export const nextPollCursor = (selected: readonly GroupMember[], count: number) => {
  return Option.match(Array.last(selected), {
    onNone: Function.constant(0),
    onSome: (member) => {
      return (member.index + 1) % count;
    },
  });
};
