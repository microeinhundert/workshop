import { Array, Duration, Effect, Option, Result, Schema, Stream } from 'effect';

import type { observeOperation } from '@/features/generations/lib/generation-observation';
import { type GroupMember, nextPollCursor, pendingSlice } from '@/features/generations/lib/group-members';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '@/features/generations/lib/group-records';
import { MAX_GROUP_COUNT } from '@/features/generations/model/group-request';
import { POLL_CHECK_INTERVAL } from '@/features/generations/model/polling-policy';
import { domain } from '@/shared/lib/domain-effect';
import { ValidationError } from '@/shared/model/domain-errors';
import type { GenerationRef } from '@/shared/model/identity';

/**
 * Provider timeout for one member check, short enough that a slice of members fits in one call.
 */
const MEMBER_POLL_TIMEOUT = Duration.seconds(5);

/**
 * Whether a poll cursor names a valid member position.
 */
const isPollCursor = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_GROUP_COUNT - 1, minimum: 0 })));

/**
 * Checks one generation without touching its group.
 */
type Observe = ReturnType<typeof observeOperation>;

/**
 * One poll of a group's progress: the member cursor it starts from and the pause before it.
 */
interface ProgressPoll {
  readonly cursor: number;
  readonly delay: Duration.Duration;
}

/**
 * The first poll of a group's progress: from the first member, right away.
 */
const FIRST_PROGRESS_POLL: ProgressPoll = { cursor: 0, delay: Duration.zero };

/**
 * Fails unless the poll cursor names a valid member position.
 */
const requirePollCursor = (cursor: number): Result.Result<number, ValidationError> => {
  if (!isPollCursor(cursor)) {
    return Result.fail(ValidationError.make({ message: `Bulk poll cursor must be an integer from 0 to ${MAX_GROUP_COUNT - 1}` }));
  }

  return Result.succeed(cursor);
};

/**
 * Checks one member, turning its failure into a per-member error so one bad member cannot fail the whole group
 * poll.
 */
const pollMember = Effect.fn('Generations.pollMember')(function* (observe: Observe, member: GroupMember) {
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

    const group = yield* loadGroup(services.draftAccess, ref);
    const jobs = yield* loadMembers(group);
    const selected = pendingSlice(group, jobs, cursor);

    const outcomes = yield* Effect.forEach(
      selected,
      (member) => {
        return pollMember(observe, member);
      },
      { concurrency: 1 },
    );

    const detail = yield* projectGroup(services.events, group);

    return { ...detail, next_poll_cursor: nextPollCursor(selected, group.count), poll_errors: Array.getFailures(outcomes) };
  });
};

/**
 * The poll that follows a group poll: from the cursor it returned, one check interval later, while members are still
 * generating.
 */
const followingPoll = (group: Effect.Success<ReturnType<ReturnType<typeof pollGroupOperation>>>) => {
  if (!group.polling.continue_polling) {
    return Option.none<ProgressPoll>();
  }

  return Option.some({ cursor: group.next_poll_cursor, delay: POLL_CHECK_INTERVAL });
};

/**
 * Builds the operation that follows a group's progress while its members generate: one group poll right away, then
 * one per check interval, each resuming at the cursor the previous one returned, until the group settles. Like a
 * single poll it never submits queued members; the stream lives only as long as its reader.
 */
export const groupProgressOperation = (pollGroup: ReturnType<typeof pollGroupOperation>) => {
  return (ref: GenerationRef) => {
    return Stream.paginate(
      FIRST_PROGRESS_POLL,
      Effect.fnUntraced(function* (poll: ProgressPoll) {
        yield* Effect.sleep(poll.delay);
        const group = yield* pollGroup(ref, poll.cursor);

        return [[group], followingPoll(group)] as const;
      }),
    );
  };
};

/**
 * Builds the operation that reports a group's current state from its members without contacting BFL.
 */
export const groupStatusOperation = (draftAccess: RecordServices['draftAccess']) => {
  return Effect.fn('Generations.groupStatus')(function* (ref: GenerationRef) {
    const group = yield* loadGroup(draftAccess, ref);
    const jobs = yield* loadMembers(group);

    return group.detail(jobs);
  });
};
