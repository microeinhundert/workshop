import { DateTime, Effect, Predicate, Result } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import type { Composition } from '@/features/drafts/model/composition';
import { unsubmittedSlice } from '@/features/generations/lib/bulk-members';
import { type BulkDependencies, loadBatch, loadMembers, project } from '@/features/generations/lib/bulk-records';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { BulkGeneration, requireBulkCount, requireMatchingBulkCount, requireUnreservedRequestId } from '@/features/generations/model/bulk-generation';
import { type GenerationRecord, requireBulkGeneration } from '@/features/generations/model/generation-record';
import { domain } from '@/shared/lib/effects';
import { type GenerationRef, newIdentifier } from '@/shared/model/identity';

/**
 * Shown when a group is requested before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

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
const requireResumableBatch = (found: GenerationRecord | null, count: number) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const batch = yield* requireBulkGeneration(record);
    yield* requireMatchingBulkCount(batch, count);
    yield* requireVisibleGeneration(batch);

    return batch;
  });
};

/**
 * Creates and claims a new group after the same input, reference and BFL checks a single submission makes.
 * A concurrent claim of the same request ID wins silently.
 */
const claim = Effect.fn('Bulk.claim')(function* (dependencies: BulkDependencies, { composition, count, ref }: GroupClaim) {
  yield* domain(() => {
    return composition.generationInput();
  });
  yield* dependencies.drafts.loadReferences(composition.referenceImages);
  const key = yield* dependencies.credentials.get();
  yield* domain(() => {
    return requireBflConnection(key, CONNECT_BFL);
  });
  const memberIds = yield* Effect.replicateEffect(newIdentifier(dependencies.random), count);
  const now = yield* DateTime.now;

  const candidate = yield* domain(() => {
    return BulkGeneration.create({ composition, count, memberIds, now, ref });
  });

  yield* dependencies.records.claim(candidate);
});

/**
 * Returns the stored record for the request ID, claiming a new group first when none exists.
 */
const findOrClaim = Effect.fn('Bulk.findOrClaim')(function* (dependencies: BulkDependencies, ref: GenerationRef, count: number) {
  const composition = yield* dependencies.draftAccess.composition(ref.draftId);
  const existing = yield* dependencies.records.get(ref);

  if (Predicate.isNotNull(existing)) {
    return existing;
  }

  yield* claim(dependencies, { composition, count, ref });

  return yield* dependencies.records.get(ref);
});

/**
 * Submits the next slice of unsubmitted members, re-checking before each one that the group was not
 * deleted.
 */
const submitNextMembers = Effect.fn('Bulk.submitNextMembers')(function* (dependencies: BulkDependencies, batch: BulkGeneration) {
  const jobs = yield* loadMembers(dependencies, batch);

  const composition = yield* domain(() => {
    return batch.requireSnapshot();
  });

  yield* Effect.forEach(
    unsubmittedSlice(batch, jobs),
    Effect.fnUntraced(function* (member) {
      yield* loadBatch(dependencies, batch.ref);
      yield* dependencies.generations.generate(member.ref, {
        composition,
        id: batch.ref.requestId,
        index: member.index + 1,
      });
    }),
    { concurrency: 1, discard: true },
  );
});

/**
 * Builds the operation that creates or resumes a group and submits its next slice of members.
 */
export const generateOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.generate')(function* (ref: GenerationRef, count: number) {
    yield* domain(() => {
      return requireBulkRequest(ref, count);
    });
    const found = yield* findOrClaim(dependencies, ref, count);

    const batch = yield* domain(() => {
      return requireResumableBatch(found, count);
    });

    yield* submitNextMembers(dependencies, batch);

    return yield* project(dependencies, batch);
  });
};
