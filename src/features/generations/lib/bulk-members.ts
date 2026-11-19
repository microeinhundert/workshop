import { Array, Function, Option, pipe } from 'effect';

import type { BulkGeneration, BulkMembers } from '@/features/generations/model/bulk-generation';
import { type Generation, isGenerationPending } from '@/features/generations/model/generation';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Most members submitted or polled per call, keeping each request short while clients resume the rest.
 */
const BULK_WORK_PER_CALL = 3;

/**
 * A group member with its position and its generation, absent while it was not submitted yet.
 */
export interface BulkMember {
  readonly index: number;
  readonly job: Option.Option<Generation>;
  readonly ref: GenerationRef;
}

/**
 * Pairs each member reference with its position and loaded generation.
 */
const bulkMembers = (batch: BulkGeneration, jobs: BulkMembers): readonly BulkMember[] => {
  return Array.map(batch.memberRefs, (ref, index) => {
    return { index, job: Option.flatten(Array.get(jobs, index)), ref };
  });
};

/**
 * Picks the next slice of members that were not submitted yet, in member order.
 */
export const unsubmittedSlice = (batch: BulkGeneration, jobs: BulkMembers) => {
  return pipe(
    bulkMembers(batch, jobs),
    Array.filter((member) => {
      return Option.isNone(member.job);
    }),
    Array.take(BULK_WORK_PER_CALL),
  );
};

/**
 * Picks the next slice of pending members, starting at the cursor and wrapping around the group.
 */
export const pendingSlice = (batch: BulkGeneration, jobs: BulkMembers, cursor: number) => {
  return pipe(
    Array.rotate(bulkMembers(batch, jobs), -cursor),
    Array.filter((member) => {
      return Option.exists(member.job, (job) => {
        return isGenerationPending(job.status);
      });
    }),
    Array.take(BULK_WORK_PER_CALL),
  );
};

/**
 * Where the next poll should start: right after the last member checked, wrapping around the group, so
 * repeated polls cycle fairly through all members.
 */
export const nextPollCursor = (selected: readonly BulkMember[], count: number) => {
  return Option.match(Array.last(selected), {
    onNone: Function.constant(0),
    onSome: (member) => {
      return (member.index + 1) % count;
    },
  });
};
