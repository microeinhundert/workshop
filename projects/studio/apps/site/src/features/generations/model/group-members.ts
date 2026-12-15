import { Array, Function, Option, pipe } from 'effect';

import type { GroupMembers } from '#src/features/generations/model/generation-group.ts';
import { isGenerationPending } from '#src/features/generations/model/generation-status.ts';
import type { ListedMember } from '#src/features/generations/model/listed-member.ts';

/**
 * Most members submitted or polled per call, keeping each request short while clients resume the rest.
 */
export const GROUP_WORK_PER_CALL = 3;

/**
 * A group member with its position in creation order, starting at zero.
 */
export interface GroupMember {
  readonly generation: ListedMember;
  readonly index: number;
}

/**
 * How many members of a group were not deleted: the images it keeps, which its cap counts.
 */
export const countKept = (members: GroupMembers) => {
  return Array.length(
    Array.filter(members, (member) => {
      return !member.isDeleted;
    }),
  );
};

/**
 * Pairs each member with its position.
 */
const positioned = (members: GroupMembers): readonly GroupMember[] => {
  return Array.map(members, (generation, index) => {
    return {
      generation,
      index,
    };
  });
};

/**
 * Picks the next slice of pending members, starting at the cursor and wrapping around the group.
 */
export const pendingSlice = (members: GroupMembers, cursor: number) => {
  return pipe(
    Array.rotate(positioned(members), -cursor),
    Array.filter((member) => {
      return isGenerationPending(member.generation.status);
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
