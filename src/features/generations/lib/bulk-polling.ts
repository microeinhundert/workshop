import { Array, Duration, Effect, Result, Schema } from 'effect';

import { type BulkMember, nextPollCursor, pendingSlice } from '@/features/generations/lib/bulk-members';
import { type BulkDependencies, loadBatch, loadMembers, project } from '@/features/generations/lib/bulk-records';
import { MAX_BULK_COUNT } from '@/features/generations/model/bulk-generation';
import { domain } from '@/shared/lib/effects';
import { ValidationError } from '@/shared/model/domain-errors';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Provider timeout for one member check, short enough that a slice of members fits in one call.
 */
const MEMBER_POLL_TIMEOUT = Duration.seconds(5);

/**
 * Whether a poll cursor names a valid member position.
 */
const isPollCursor = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_BULK_COUNT - 1, minimum: 0 })));

/**
 * Fails unless the poll cursor names a valid member position.
 */
const requirePollCursor = (cursor: number): Result.Result<number, ValidationError> => {
  if (!isPollCursor(cursor)) {
    return Result.fail(ValidationError.make({ message: `Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}` }));
  }

  return Result.succeed(cursor);
};

/**
 * Polls one member, turning its failure into a per-member error so one bad member cannot fail the whole
 * group poll.
 */
const pollMember = Effect.fn('Bulk.pollMember')(function* (dependencies: BulkDependencies, member: BulkMember) {
  const outcome = yield* Effect.result(dependencies.generations.poll(member.ref, MEMBER_POLL_TIMEOUT));

  return Result.mapError(outcome, (failure) => {
    return { index: member.index + 1, message: failure.message };
  });
});

/**
 * Polls the given members one after another, collecting each member's outcome.
 */
const pollMembers = (dependencies: BulkDependencies, members: readonly BulkMember[]) => {
  return Effect.forEach(
    members,
    (member) => {
      return pollMember(dependencies, member);
    },
    { concurrency: 1 },
  );
};

/**
 * Builds the operation that polls the next slice of pending members and returns the refreshed group with a
 * cursor for the following poll.
 */
export const pollOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.poll')(function* (ref: GenerationRef, requestedCursor?: number) {
    const cursor = yield* domain(() => {
      return requirePollCursor(requestedCursor ?? 0);
    });

    const batch = yield* loadBatch(dependencies, ref);
    const jobs = yield* loadMembers(dependencies, batch);
    const selected = pendingSlice(batch, jobs, cursor);
    const outcomes = yield* pollMembers(dependencies, selected);
    const detail = yield* project(dependencies, batch);

    return {
      ...detail,
      next_poll_cursor: nextPollCursor(selected, batch.count),
      poll_errors: Array.getFailures(outcomes),
    };
  });
};
