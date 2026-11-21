import { DateTime, Effect, Option, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { Composition } from '#src/features/drafts/model/composition.ts';
import type { MemberSubmission, SubmissionServices } from '#src/features/generations/lib/generation-submission.ts';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '#src/features/generations/lib/group-records.ts';
import { prepareSubmission } from '#src/features/generations/lib/submission-preparation.ts';
import { GenerationGroup, requireMatchingGroupCount } from '#src/features/generations/model/generation-group.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { type GenerationRecord, requireGenerationGroup } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { unsubmittedSlice } from '#src/features/generations/model/group-members.ts';
import { requireGroupCount, requireUnreservedRequestId } from '#src/features/generations/model/group-request.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, newIdentifier } from '#src/shared/model/identifiers.ts';

/**
 * The collaborators a group submission uses: the record steps, draft references for the pre-claim checks, secure
 * randomness for member IDs and the member submission it repeats.
 */
interface GroupSubmissionServices<Failure, Requirements> extends RecordServices {
  readonly drafts: SubmissionServices['drafts'];
  readonly random: SecureRandom.SecureRandom['Service'];
  readonly submitMember: (ref: GenerationRef, member: MemberSubmission) => Effect.Effect<unknown, Failure, Requirements>;
}

/**
 * A new group to claim: its reference, the composition its members render and how many members it has.
 */
interface GroupClaim {
  readonly composition: Composition;
  readonly count: number;
  readonly ref: GenerationRef;
}

/**
 * Fails unless a group request has a valid size and does not reuse a reserved member ID.
 */
const requireGroupRequest = (ref: GenerationRef, count: number) => {
  return Result.gen(function* () {
    yield* requireGroupCount(count);
    yield* requireUnreservedRequestId(ref);
  });
};

/**
 * Fails unless the record is a visible group created with the same size the request asks for.
 */
const requireResumableGroup = (found: Option.Option<GenerationRecord>, count: number) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const group = yield* requireGenerationGroup(record);
    yield* requireMatchingGroupCount(group, count);
    yield* requireVisibleGeneration(group);

    return group;
  });
};

/**
 * Creates and claims a new group after the same pre-claim checks a single submission makes. A concurrent claim of the
 * same request ID wins silently.
 */
const claimGroup = Effect.fn('Generations.claimGroup')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, { composition, count, ref }: GroupClaim) {
  yield* prepareSubmission(services.drafts, composition);
  const memberIds = yield* Effect.replicateEffect(newIdentifier(services.random), count);
  const now = yield* DateTime.now;

  const candidate = yield* domain(() => {
    return GenerationGroup.create({
      composition,
      count,
      memberIds,
      now,
      ref,
    });
  });

  const generations = yield* Generations;
  yield* generations.claim(candidate);
});

/**
 * Returns the stored record for the request ID, claiming a new group first when none exists.
 */
const findOrClaim = Effect.fn('Generations.findOrClaim')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, ref: GenerationRef, count: number) {
  const composition = yield* services.draftAccess.composition(ref.draftId);
  const generations = yield* Generations;
  const existing = yield* generations.get(ref);

  if (Option.isSome(existing)) {
    return existing;
  }

  yield* claimGroup(services, {
    composition,
    count,
    ref,
  });

  return yield* generations.get(ref);
});

/**
 * Submits the next slice of unsubmitted members, re-checking before each one that the group was not deleted.
 */
const submitNextMembers = Effect.fn('Generations.submitNextMembers')(function* <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>, group: GenerationGroup) {
  const jobs = yield* loadMembers(group);

  const composition = yield* domain(() => {
    return group.requireInput();
  });

  yield* Effect.forEach(
    unsubmittedSlice(group, jobs),
    Effect.fnUntraced(function* (member) {
      yield* loadGroup(services.draftAccess, group.ref);
      yield* services.submitMember(member.ref, {
        batchId: group.ref.requestId,
        batchIndex: member.index + 1,
        composition,
      });
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * Builds the operation that creates or resumes a group and submits its next slice of members.
 */
export const submitGroupOperation = <Failure, Requirements>(services: GroupSubmissionServices<Failure, Requirements>) => {
  return Effect.fn('Generations.submitGroup')(function* (ref: GenerationRef, count: number) {
    yield* domain(() => {
      return requireGroupRequest(ref, count);
    });
    const found = yield* findOrClaim(services, ref, count);

    const group = yield* domain(() => {
      return requireResumableGroup(found, count);
    });

    yield* submitNextMembers(services, group);

    return yield* projectGroup(services.events, group);
  });
};
