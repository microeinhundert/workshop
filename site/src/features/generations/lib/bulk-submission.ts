import { DateTime, Effect, Option, Result } from 'effect';
import type { SecureRandom } from 'effect/crypto';

import type { Composition } from '@/features/drafts/model/composition';
import { unsubmittedSlice } from '@/features/generations/lib/bulk-members';
import { loadGroup, loadMembers, projectGroup, type RecordServices } from '@/features/generations/lib/bulk-records';
import type { SubmissionServices, submitOperations } from '@/features/generations/lib/generation-submission';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { prepareSubmission } from '@/features/generations/lib/submission-preparation';
import { BulkGeneration, requireBulkCount, requireMatchingBulkCount, requireUnreservedRequestId } from '@/features/generations/model/bulk-generation';
import { type GenerationRecord, requireBulkGeneration } from '@/features/generations/model/generation-record';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { type GenerationRef, newIdentifier } from '@/shared/model/identity';

/**
 * The collaborators a group submission uses: the record steps, draft references for the pre-claim checks, secure
 * randomness for member IDs and the member submission it repeats.
 */
export interface GroupSubmissionServices extends RecordServices {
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
const requireBulkRequest = (ref: GenerationRef, count: number) => {
  return Result.gen(function* () {
    yield* requireBulkCount(count);
    yield* requireUnreservedRequestId(ref);
  });
};

/**
 * Fails unless the record is a visible group created with the same size the request asks for.
 */
const requireResumableBatch = (found: Option.Option<GenerationRecord>, count: number) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const batch = yield* requireBulkGeneration(record);
    yield* requireMatchingBulkCount(batch, count);
    yield* requireVisibleGeneration(batch);

    return batch;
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
    return BulkGeneration.create({ composition, count, memberIds, now, ref });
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
const submitNextMembers = Effect.fn('Generations.submitNextMembers')(function* (services: GroupSubmissionServices, batch: BulkGeneration) {
  const jobs = yield* loadMembers(batch);

  const composition = yield* domain(() => {
    return batch.requireSnapshot();
  });

  yield* Effect.forEach(
    unsubmittedSlice(batch, jobs),
    Effect.fnUntraced(function* (member) {
      yield* loadGroup(services.draftAccess, batch.ref);
      yield* services.submitMember(member.ref, { composition, id: batch.ref.requestId, index: member.index + 1 });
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
      return requireBulkRequest(ref, count);
    });
    const found = yield* findOrClaim(services, ref, count);

    const batch = yield* domain(() => {
      return requireResumableBatch(found, count);
    });

    yield* submitNextMembers(services, batch);

    return yield* projectGroup(services.events, batch);
  });
};
