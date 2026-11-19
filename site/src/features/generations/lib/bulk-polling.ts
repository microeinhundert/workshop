import { Array, Duration, Effect, Result, Schema } from 'effect';

import { type BulkMember, nextPollCursor, pendingSlice } from '@/features/generations/lib/bulk-members';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '@/features/generations/lib/bulk-records';
import type { observeOperation } from '@/features/generations/lib/generation-observation';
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
 * Checks one generation without touching its group.
 */
type Observe = ReturnType<typeof observeOperation>;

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
 * Checks one member, turning its failure into a per-member error so one bad member cannot fail the whole group
 * poll.
 */
const pollMember = Effect.fn('Generations.pollMember')(function* (observe: Observe, member: BulkMember) {
  const outcome = yield* Effect.result(observe(member.ref, MEMBER_POLL_TIMEOUT));

  return Result.mapError(outcome, (failure) => {
    return { index: member.index + 1, message: failure.message };
  });
});

/**
 * Builds the operation that checks the next slice of pending members, projects the group once and returns it with a
 * cursor for the following poll. Queued members are never submitted here.
 */
export const pollGroupOperation = (services: RecordServices, observe: Observe) => {
  return Effect.fn('Generations.pollGroup')(function* (ref: GenerationRef, requestedCursor?: number) {
    const cursor = yield* domain(() => {
      return requirePollCursor(requestedCursor ?? 0);
    });

    const batch = yield* loadGroup(services.draftAccess, ref);
    const jobs = yield* loadMembers(batch);
    const selected = pendingSlice(batch, jobs, cursor);

    const outcomes = yield* Effect.forEach(
      selected,
      (member) => {
        return pollMember(observe, member);
      },
      { concurrency: 1 },
    );

    const detail = yield* projectGroup(services.events, batch);

    return { ...detail, next_poll_cursor: nextPollCursor(selected, batch.count), poll_errors: Array.getFailures(outcomes) };
  });
};

/**
 * Builds the operation that reports a group's current state from its members without contacting BFL.
 */
export const groupStatusOperation = (draftAccess: RecordServices['draftAccess']) => {
  return Effect.fn('Generations.groupStatus')(function* (ref: GenerationRef) {
    const batch = yield* loadGroup(draftAccess, ref);
    const jobs = yield* loadMembers(batch);

    return batch.detail(jobs);
  });
};
