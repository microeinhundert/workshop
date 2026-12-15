import { Array, DateTime, Effect, Function, Option, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import { Composition } from '#src/features/drafts/model/composition.ts';
import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import type { MemberSubmission } from '#src/features/generations/lib/generation-submission.ts';
import { keepingGroupOf, loadGroup, loadMembers, type RecordServices } from '#src/features/generations/lib/group-records.ts';
import { claimIn, type MemberClaim } from '#src/features/generations/lib/member-claim.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { requireStoredGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { RepeatRequestSchema } from '#src/features/generations/model/generation-views.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import { countKept } from '#src/features/generations/model/group-members.ts';
import { requireRoomInGroup, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, GenerationRefSchema, newId, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError } from '#src/shared/model/studio-failures.ts';

/**
 * The collaborators a repeat uses: the record steps, secure randomness for the id of a new group and the member
 * submission that pays for the repeat.
 */
interface RepeatServices<Failure, Requirements> extends RecordServices {
  readonly random: SecureRandom.SecureRandom['Service'];
  readonly submitMember: (ref: GenerationRef, member: MemberSubmission) => Effect.Effect<Generation, Failure, Requirements>;
}

/**
 * Fails when the repeat's request ID is one reserved for group members, answering the repeat's reference in the
 * original's draft.
 */
const requireRepeatRef = (original: GenerationRef, repeatRequestId: RequestId) => {
  const ref = {
    draftId: original.draftId,
    requestId: repeatRequestId,
  };

  return Result.map(requireUnreservedRequestId(ref), Function.constant(ref));
};

/**
 * Loads the generation to repeat: a live individual generation.
 */
const loadOriginal = Effect.fn('Generations.loadOriginal')(function* (ref: GenerationRef) {
  const generations = yield* Generations;
  const found = yield* generations.get(ref);

  return yield* domain(() => {
    return Result.gen(function* () {
      const generation = yield* requireStoredGeneration(found);
      yield* requireVisibleGeneration(generation);

      return generation;
    });
  });
});

/**
 * A new group generated from the composition for an original that belongs to no group, not stored yet.
 */
const newGroup = Effect.fn('Generations.newGroup')(function* (random: SecureRandom.SecureRandom['Service'], original: Generation, composition: Composition) {
  const requestId = yield* newId(RequestIdSchema, random);
  const now = yield* DateTime.now;

  return yield* domain(() => {
    return GenerationGroup.requireNewGroup({
      composition,
      now,
      ref: GenerationRefSchema.make({
        draftId: original.draftId,
        requestId,
      }),
    });
  });
});

/**
 * The place a repeat of the original takes in a group.
 */
const repeatIn = (original: Generation, groupId: RequestId): GroupMembership => {
  return {
    groupId,
    origin: 'repeat',
    repeatOf: original.requestId,
  };
};

/**
 * Joins a repeat to a group that stands, once the group is confirmed visible and has room for one more image
 * (`requireRoomInGroup`).
 */
const joinStanding = Effect.fn('Generations.joinStanding')(function* (draftAccess: RecordServices['draftAccess'], original: Generation, groupId: RequestId) {
  const group = yield* loadGroup(
    draftAccess,
    GenerationRefSchema.make({
      draftId: original.draftId,
      requestId: groupId,
    }),
  );

  const members = yield* loadMembers(group);

  yield* domain(() => {
    return requireRoomInGroup(countKept(members), 1);
  });

  return claimIn(repeatIn(original, group.requestId));
});

/**
 * The claim of a repeat whose group start moved the original nowhere: lost to the record another request stored under
 * the repeat's key, or refused because the original was deleted.
 */
const unstarted = Effect.fn('Generations.unstarted')(function* (generation: Generation) {
  const generations = yield* Generations;
  const stored = yield* generations.get(generation.ref);

  if (Option.isNone(stored)) {
    return yield* NotFoundError.make({
      message: 'Generation deleted',
    });
  }

  return {
    generation,
    isClaimed: false,
  };
});

/**
 * Claims a repeat together with the start of the new group the standalone original moves into, in one write, so the
 * original never moves into a group its repeat was not claimed into. When a concurrent repeat moved the original into
 * its group first, the repeat joins that group.
 */
const claimStarting = (draftAccess: RecordServices['draftAccess'], original: Generation, candidate: GenerationGroup): MemberClaim => {
  return Effect.fnUntraced(function* (record) {
    const generation = record(repeatIn(original, candidate.requestId));
    const groupMemberships = yield* GroupMemberships;
    const joined = yield* groupMemberships.start(original.ref, candidate, generation);

    if (Option.isNone(joined)) {
      return yield* unstarted(generation);
    }

    if (joined.value === candidate.requestId) {
      return {
        generation,
        isClaimed: true,
      };
    }

    const claim = yield* joinStanding(draftAccess, original, joined.value);

    return yield* claim(record);
  });
};

/**
 * How a repeat of the original joins its group, found once the repeat is prepared: into the original's group, or
 * together with a new group the standalone original moves into.
 */
const joinRepeat = <Failure, Requirements>(services: RepeatServices<Failure, Requirements>, original: Generation, composition: Composition) => {
  return Option.match(Option.fromUndefinedOr(original.groupId), {
    onNone: () => {
      return Effect.map(newGroup(services.random, original, composition), (candidate) => {
        return claimStarting(services.draftAccess, original, candidate);
      });
    },
    onSome: (groupId) => {
      return joinStanding(services.draftAccess, original, groupId);
    },
  });
};

/**
 * Submits a repeat under its own request ID from the original's saved input and refreshes the group it joined.
 */
const submitRepeat = Effect.fn('Generations.submitRepeat')(function* <Failure, Requirements>(services: RepeatServices<Failure, Requirements>, originalRef: GenerationRef, ref: GenerationRef) {
  const original = yield* loadOriginal(originalRef);

  const input = yield* domain(() => {
    return original.requireRepeatInput();
  });

  const now = yield* DateTime.now;
  const composition = Composition.fromInput(original.draftId, input, now);

  return yield* services
    .submitMember(ref, {
      composition,
      join: joinRepeat(services, original, composition),
    })
    .pipe(keepingGroupOf(services, original.ref));
});

/**
 * Builds the operation that repeats a generation: it submits the generation's saved input again under a new request
 * ID, records which generation it repeats and adds it to the original's group, starting a group of the two when the
 * original is alone. Repeating the call with the same request ID answers the repeat it already submitted, without
 * paying again.
 */
export const repeatOperation = <Failure, Requirements>(services: RepeatServices<Failure, Requirements>) => {
  return Effect.fn('Generations.repeat')(function* (request: typeof RepeatRequestSchema.Type) {
    const repeatRef = yield* domain(() => {
      return requireRepeatRef(request, request.repeatRequestId);
    });

    const existing = yield* findAddressedRecord(services.draftAccess, repeatRef);

    if (Option.isSome(existing)) {
      return yield* domain(() => {
        return requireSingleGeneration(existing.value);
      });
    }

    return yield* submitRepeat(services, request, repeatRef);
  });
};
