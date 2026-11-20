import { DateTime, Effect, Option, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { Composition } from '@/features/drafts/model/composition';
import type { SubmissionServices, submitOperations } from '@/features/generations/lib/generation-submission';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '@/features/generations/lib/group-records';
import { prepareSubmission } from '@/features/generations/lib/submission-preparation';
import { GenerationGroup, requireMatchingGroupCount } from '@/features/generations/model/generation-group';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/model/generation-guards';
import { type GenerationRecord, requireGenerationGroup } from '@/features/generations/model/generation-record';
import { Generations } from '@/features/generations/model/generation-repository';
import { unsubmittedSlice } from '@/features/generations/model/group-members';
import { requireGroupCount, requireUnreservedRequestId } from '@/features/generations/model/group-request';
import { domain } from '@/shared/lib/domain-effect';
import { type GenerationRef, newIdentifier } from '@/shared/model/identifiers';

/**
 * The collaborators a group submission uses: the record steps, draft references for the pre-claim checks, secure
 * randomness for member IDs and the member submission it repeats.
 */
interface GroupSubmissionServices extends RecordServices {
  readonly drafts: SubmissionServices['drafts'];
  readonly random: SecureRandom.SecureRandom['Service'];
  readonly submitMember: ReturnType<typeof submitOperations>['submitMember'];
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
const claimGroup = Effect.fn('Generations.claimGroup')(function* (services: GroupSubmissionServices, { composition, count, ref }: GroupClaim) {
  yield* prepareSubmission(services.drafts, composition);
  const memberIds = yield* Effect.replicateEffect(newIdentifier(services.random), count);
  const now = yield* DateTime.now;

  const candidate = yield* domain(() => {
    return GenerationGroup.create({ composition, count, memberIds, now, ref });
  });

  const generations = yield* Generations;
  yield* generations.claim(candidate);
});

/**
 * Returns the stored record for the request ID, claiming a new group first when none exists.
 */
const findOrClaim = Effect.fn('Generations.findOrClaim')(function* (services: GroupSubmissionServices, ref: GenerationRef, count: number) {
  const composition = yield* services.draftAccess.composition(ref.draftId);
  const generations = yield* Generations;
  const existing = yield* generations.get(ref);

  if (Option.isSome(existing)) {
    return existing;
  }

  yield* claimGroup(services, { composition, count, ref });

  return yield* generations.get(ref);
});

/**
 * Submits the next slice of unsubmitted members, re-checking before each one that the group was not deleted.
 */
const submitNextMembers = Effect.fn('Generations.submitNextMembers')(function* (services: GroupSubmissionServices, group: GenerationGroup) {
  const jobs = yield* loadMembers(group);

  const composition = yield* domain(() => {
    return group.requireInput();
  });

  yield* Effect.forEach(
    unsubmittedSlice(group, jobs),
    Effect.fnUntraced(function* (member) {
      yield* loadGroup(services.draftAccess, group.ref);
      yield* services.submitMember(member.ref, { batchId: group.ref.requestId, batchIndex: member.index + 1, composition });
    }),
    { concurrency: 1, discard: true },
  );
});

/**
 * Builds the operation that creates or resumes a group and submits its next slice of members.
 */
export const submitGroupOperation = (services: GroupSubmissionServices) => {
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
