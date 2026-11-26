import { DateTime, Effect, Function, Option, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { Compositions } from '#src/features/drafts/model/composition-repository.ts';
import { Composition } from '#src/features/drafts/model/composition.ts';
import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import type { MemberSubmission } from '#src/features/generations/lib/generation-submission.ts';
import { loadGroup, type RecordServices, refreshGroupOf } from '#src/features/generations/lib/group-records.ts';
import { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { requireStoredGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import type { RepeatRequestSchema } from '#src/features/generations/model/generation-views.ts';
import type { Generation } from '#src/features/generations/model/generation.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import type { GroupMembership } from '#src/features/generations/model/group-membership.ts';
import { requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, GenerationRefSchema, newId, type RequestId, RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { NotFoundError, type StudioFailure } from '#src/shared/model/studio-failures.ts';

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
 * Moves an original that belongs to no group into a new group generated from the composition, answering the group it
 * belongs to afterwards, the one a concurrent repeat started included.
 */
const startGroup = Effect.fn('Generations.startGroup')(function* (random: SecureRandom.SecureRandom['Service'], original: Generation, composition: Composition) {
  const requestId = yield* newId(RequestIdSchema, random);
  const now = yield* DateTime.now;

  const candidate = yield* domain(() => {
    return GenerationGroup.create({
      composition,
      now,
      ref: GenerationRefSchema.make({
        draftId: original.draftId,
        requestId,
      }),
    });
  });

  const groupMemberships = yield* GroupMemberships;
  const joined = yield* groupMemberships.start(original.ref, candidate);

  return yield* domain(() => {
    return Result.fromOption(joined, () => {
      return NotFoundError.make({
        message: 'Generation deleted',
      });
    });
  });
});

/**
 * The group a repeat of the original joins: its group, or a new group the standalone original moves into.
 */
const groupOf = Effect.fn('Generations.groupOf')(function* (random: SecureRandom.SecureRandom['Service'], original: Generation, composition: Composition) {
  const groupId = yield* Option.match(Option.fromUndefinedOr(original.groupId), {
    onNone: () => {
      return startGroup(random, original, composition);
    },
    onSome: Effect.succeed,
  });

  return GenerationRefSchema.make({
    draftId: original.draftId,
    requestId: groupId,
  });
});

/**
 * Joins a repeat to its original's group, once the repeat is prepared and about to be claimed.
 */
const joinRepeat = Effect.fnUntraced(function* <Failure, Requirements>(
  services: RepeatServices<Failure, Requirements>,
  original: Generation,
  composition: Composition,
): Effect.fn.Return<GroupMembership, StudioFailure, Compositions | Generations | GroupMemberships> {
  const groupRef = yield* groupOf(services.random, original, composition);
  const group = yield* loadGroup(services.draftAccess, groupRef);

  return {
    groupId: group.requestId,
    origin: 'repeat',
    repeatOf: original.requestId,
  };
});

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

  const repeat = yield* services.submitMember(ref, {
    composition,
    join: joinRepeat(services, original, composition),
  });

  yield* refreshGroupOf(services, repeat.ref);

  return repeat;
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
