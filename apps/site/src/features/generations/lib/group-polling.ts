import { Array, Duration, Effect, Option, Result, Schema, Stream, Tuple } from 'effect';

import { keepingGroup, loadGroup, loadMembers, projectGroup, type RecordServices } from '#src/features/generations/lib/group-records.ts';
import type { PollingGuidanceSchema } from '#src/features/generations/model/generation-views.ts';
import { type GroupMember, nextPollCursor, pendingSlice } from '#src/features/generations/model/group-members.ts';
import type { GroupPollRequestSchema } from '#src/features/generations/model/group-views.ts';
import { POLL_CHECK_INTERVAL } from '#src/features/generations/model/polling-policy.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import type { GenerationRef } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Provider timeout for one member check, short enough that a slice of members fits in one call.
 */
const MEMBER_POLL_TIMEOUT = Duration.seconds(5);

/**
 * Whether a poll cursor names a member position; a position past the last member wraps around the group.
 */
const isPollCursor = Schema.is(Schema.Natural);

/**
 * Checks one generation without touching its group, giving up on the provider after a timeout.
 */
type Observe<Failure, Requirements> = (ref: GenerationRef, timeout: Duration.Duration) => Effect.Effect<unknown, Failure, Requirements>;

/**
 * A failure of one member check, reported to the caller by its message.
 */
interface MemberFailure {
  readonly message: string;
}

/**
 * What decides the poll after a group poll: the member cursor it returned and whether to poll again.
 */
interface PolledGroup {
  readonly nextPollCursor: number;
  readonly polling: typeof PollingGuidanceSchema.Type;
}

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
const FIRST_PROGRESS_POLL: ProgressPoll = {
  cursor: 0,
  delay: Duration.zero,
};

/**
 * Fails unless the poll cursor names a valid member position.
 */
const requirePollCursor = (cursor: number): Result.Result<number, ValidationError> => {
  if (!isPollCursor(cursor)) {
    return Result.fail(
      ValidationError.make({
        message: 'Group poll cursor must be a whole number from 0',
      }),
    );
  }

  return Result.succeed(cursor);
};

/**
 * Checks one member, turning its failure into a per-member error so one bad member cannot fail the whole group
 * poll.
 */
const pollMember = Effect.fn('Generations.pollMember')(function* <Failure extends MemberFailure, Requirements>(observe: Observe<Failure, Requirements>, member: GroupMember) {
  const outcome = yield* Effect.result(observe(member.generation.ref, MEMBER_POLL_TIMEOUT));

  return Result.mapError(outcome, (failure) => {
    return {
      index: member.index + 1,
      message: failure.message,
    };
  });
});

/**
 * Checks the selected members one after another, collecting each member's outcome.
 */
const pollMembers = <Failure extends MemberFailure, Requirements>(observe: Observe<Failure, Requirements>, members: readonly GroupMember[]) => {
  return Effect.forEach(
    members,
    (member) => {
      return pollMember(observe, member);
    },
    {
      concurrency: 1,
    },
  );
};

/**
 * Builds the operation that checks the next slice of pending members, projects the group once and returns it with a
 * cursor for the following poll. Each poll checks its members with a fresh check from `observeForPoll`, so a check
 * can keep state for one poll only. Polling never submits anything.
 */
export const pollGroupOperation = <Failure extends MemberFailure, Requirements>(services: RecordServices, observeForPoll: () => Observe<Failure, Requirements>) => {
  return Effect.fn('Generations.pollGroup')(function* (poll: typeof GroupPollRequestSchema.Type) {
    const cursor = yield* domain(() => {
      return requirePollCursor(poll.pollCursor);
    });

    const group = yield* loadGroup(services.draftAccess, poll);
    const members = yield* loadMembers(group);
    const selected = pendingSlice(members, cursor);

    const outcomes = yield* pollMembers(observeForPoll(), selected).pipe(keepingGroup(services.events, group));

    const detail = yield* projectGroup(services.events, group);

    return {
      ...detail,
      nextPollCursor: nextPollCursor(selected, Array.length(members)),
      pollErrors: Array.getFailures(outcomes),
    };
  });
};

/**
 * The poll that follows a group poll: from the cursor it returned, one check interval later, while members are still
 * generating.
 */
const followingPoll = (group: PolledGroup) => {
  if (!group.polling.continuePolling) {
    return Option.none<ProgressPoll>();
  }

  return Option.some({
    cursor: group.nextPollCursor,
    delay: POLL_CHECK_INTERVAL,
  });
};

/**
 * Builds the operation that follows a group's progress while its members generate: one group poll right away, then
 * one per check interval, each resuming at the cursor the previous one returned, until the group settles. Like a
 * single poll it never submits anything; the stream lives only as long as its reader.
 */
export const groupProgressOperation = <Group extends PolledGroup, Failure, Requirements>(pollGroup: (poll: typeof GroupPollRequestSchema.Type) => Effect.Effect<Group, Failure, Requirements>) => {
  return (ref: GenerationRef) => {
    return Stream.paginate(
      FIRST_PROGRESS_POLL,
      Effect.fnUntraced(function* (poll: ProgressPoll) {
        yield* Effect.sleep(poll.delay);

        const group = yield* pollGroup({
          ...ref,
          pollCursor: poll.cursor,
        });

        return Tuple.make([group], followingPoll(group));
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
    const members = yield* loadMembers(group);

    return group.detail(members);
  });
};
