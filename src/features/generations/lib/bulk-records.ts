import { Effect, Option, Result } from 'effect';
import { SecureRandom } from 'effect/crypto';

import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import type { BulkGeneration } from '@/features/generations/model/bulk-generation';
import type { Generation } from '@/features/generations/model/generation';
import { type GenerationRecord, requireBulkGeneration, requireSingleGeneration } from '@/features/generations/model/generation-record';
import { Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { DomainEvents, DomainEventSchema } from '@/shared/model/domain-events';
import type { GenerationRef } from '@/shared/model/identity';
import { Credentials } from '@/shared/model/ports';

/**
 * How many member records are read from storage at once.
 */
const MEMBER_LOOKUP_CONCURRENCY = 6;

/**
 * Fails unless the record is a group, and, unless deleted groups are allowed, one that is still visible.
 */
const requireBatch = (found: GenerationRecord | null, includeDeleted: boolean) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, 'Generation group not found');
    const batch = yield* requireBulkGeneration(record);

    if (!includeDeleted) {
      yield* requireVisibleGeneration(batch);
    }

    return batch;
  });
};

/**
 * Resolves the services the group operations share once, when the service layer is built.
 */
export const BULK_SERVICES = Effect.gen(function* () {
  return {
    draftAccess: yield* DraftAccess,
    drafts: yield* DraftService,
    events: yield* DomainEvents,
    generations: yield* GenerationService,
    random: yield* SecureRandom.SecureRandom,
  };
});

/**
 * Resolves the signed-in user's repositories from the calling request.
 */
export const BULK_PORTS = Effect.gen(function* () {
  return {
    credentials: yield* Credentials,
    records: yield* Generations,
  };
});

/**
 * The services and request ports the group operations depend on.
 */
export type BulkDependencies = Effect.Success<typeof BULK_PORTS> & Effect.Success<typeof BULK_SERVICES>;

/**
 * Loads a group after confirming its draft is accessible, optionally including deleted groups.
 */
export const loadBatch = Effect.fn('Bulk.load')(function* (dependencies: BulkDependencies, ref: GenerationRef, includeDeleted?: boolean) {
  yield* dependencies.draftAccess.composition(ref.draftId);
  const found = yield* dependencies.records.get(ref);

  return yield* domain(() => {
    return requireBatch(found, includeDeleted ?? false);
  });
});

/**
 * Loads one member generation, absent when it was not submitted yet.
 */
const loadMember = Effect.fn('Bulk.loadMember')(function* (dependencies: BulkDependencies, ref: GenerationRef) {
  const record = yield* dependencies.records.get(ref).pipe(Effect.map(Option.fromNullOr));

  if (Option.isNone(record)) {
    return Option.none<Generation>();
  }

  const generation = yield* domain(() => {
    return requireSingleGeneration(record.value);
  });

  return Option.some(generation);
});

/**
 * Loads all member generations of a group in member order.
 */
export const loadMembers = (dependencies: BulkDependencies, batch: BulkGeneration) => {
  return Effect.forEach(
    batch.memberRefs,
    (ref) => {
      return loadMember(dependencies, ref);
    },
    { concurrency: MEMBER_LOOKUP_CONCURRENCY },
  );
};

/**
 * Recomputes, saves and announces the group summary from its members, failing when the group was deleted meanwhile.
 */
export const project = Effect.fn('Bulk.project')(function* (dependencies: BulkDependencies, batch: BulkGeneration) {
  const jobs = yield* loadMembers(dependencies, batch);
  const observed = batch.observe(jobs);
  const isSaved = yield* dependencies.records.save(observed);

  if (!isSaved) {
    const saved = yield* loadBatch(dependencies, batch.ref, true);
    yield* domain(() => {
      return requireVisibleGeneration(saved);
    });
  }

  const detail = observed.detail(jobs);
  yield* dependencies.events.publish(DomainEventSchema.cases.BulkProgressed.make({ counts: detail.counts, ref: batch.ref }));

  return detail;
});
