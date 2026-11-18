import { Array, Context, Effect, Layer, Option, Result } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import { BulkGeneration, MAX_BULK_COUNT, requireBulkCount, requireGenerationKind, requireMatchingBulkCount, requireSubmissionScope } from '@/features/generations/model/bulk-generation';
import { Generation, isGenerationPending } from '@/features/generations/model/generation';
import { type GenerationRecord, Generations } from '@/features/generations/model/ports';
import { isPresentText } from '@/features/generations/model/text';
import { domain } from '@/shared/lib/effects';
import { ValidationError } from '@/shared/model/domain-errors';
import { GenerationRef } from '@/shared/model/identity';
import { Credentials, Ids, Time } from '@/shared/model/ports';

export const BULK_WORK_PER_CALL = 3;

const CONNECT_BFL = 'Connect BFL on the private setup page first';

const MEMBER_LOOKUP_CONCURRENCY = 6;

const MEMBER_POLL_TIMEOUT_MS = 5000;

interface BulkMember {
  index: number;
  job: Generation | null;
  ref: GenerationRef;
}

const requirePollCursor = (cursor: number): Result.Result<number, ValidationError> => {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor >= MAX_BULK_COUNT) {
    return Result.fail(new ValidationError(`Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}`));
  }
  return Result.succeed(cursor);
};

const requireBulkRequest = (ref: GenerationRef, count: number) => {
  return Result.gen(function* () {
    yield* requireBulkCount(count);
    yield* requireSubmissionScope(ref);
  });
};

const requireBatch = (found: GenerationRecord | null, includeDeleted: boolean) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, 'Generation group not found');
    const batch = yield* requireGenerationKind(record, true);
    if (!includeDeleted) {
      yield* requireVisibleGeneration(batch);
    }
    return batch;
  });
};

const requireResumableBatch = (found: GenerationRecord | null, count: number) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found);
    const batch = yield* requireGenerationKind(record, true);
    yield* requireMatchingBulkCount(batch, count);
    yield* requireVisibleGeneration(batch);
    return batch;
  });
};

const bulkMembers = (batch: BulkGeneration, jobs: readonly (Generation | null)[]): BulkMember[] => {
  return batch.members.map((ref, index) => {
    return { index, job: jobs[index] ?? null, ref };
  });
};

const nextPollCursor = (selected: readonly BulkMember[], count: number) => {
  return Option.match(Array.last(selected), {
    onNone: () => {
      return 0;
    },
    onSome: (member) => {
      return (member.index + 1) % count;
    },
  });
};

const make = Effect.gen(function* () {
  const credentials = yield* Credentials;
  const draftAccess = yield* DraftAccess;
  const drafts = yield* DraftService;
  const generations = yield* GenerationService;
  const ids = yield* Ids;
  const records = yield* Generations;
  const time = yield* Time;

  const load = Effect.fn('Bulk.load')(function* (ref: GenerationRef, includeDeleted?: boolean) {
    yield* draftAccess.composition(ref.draftId);
    const found = yield* records.get(ref);
    return yield* domain(() => {
      return requireBatch(found, includeDeleted ?? false);
    });
  });

  const loadMember = Effect.fn('Bulk.loadMember')(function* (ref: GenerationRef) {
    const record = yield* records.get(ref);
    if (record === null) {
      return null;
    }
    return yield* domain(() => {
      return requireGenerationKind(record, false);
    });
  });

  const loadMembers = (batch: BulkGeneration) => {
    return Effect.forEach(
      batch.members,
      (ref) => {
        return loadMember(ref);
      },
      { concurrency: MEMBER_LOOKUP_CONCURRENCY },
    );
  };

  const project = Effect.fn('Bulk.project')(function* (batch: BulkGeneration) {
    const jobs = yield* loadMembers(batch);
    batch.observe(jobs);
    const isSaved = yield* records.save(batch);
    if (!isSaved) {
      const saved = yield* load(batch.ref, true);
      yield* domain(() => {
        return requireVisibleGeneration(saved);
      });
    }
    return batch.detail(jobs);
  });

  const status = Effect.fn('Bulk.status')(function* (ref: GenerationRef) {
    const batch = yield* load(ref);
    const jobs = yield* loadMembers(batch);
    return batch.detail(jobs);
  });

  const claim = Effect.fn('Bulk.claim')(function* (ref: GenerationRef, composition: Composition, count: number) {
    yield* domain(() => {
      return composition.generationInput();
    });
    yield* drafts.loadReferences(composition.references);
    const key = yield* credentials.get();
    yield* domain(() => {
      return requireBflConnection(key, CONNECT_BFL);
    });
    const memberIds = (yield* Effect.replicateEffect(ids.next, count)).values();
    const nextMemberId = () => {
      return memberIds.next().value ?? '';
    };
    const now = yield* time.timestamp;
    const candidate = yield* domain(() => {
      return BulkGeneration.create(ref, composition, count, nextMemberId, now);
    });
    yield* records.claim(candidate);
  });

  const findOrClaim = Effect.fn('Bulk.findOrClaim')(function* (ref: GenerationRef, count: number) {
    const composition = yield* draftAccess.composition(ref.draftId);
    const existing = yield* records.get(ref);
    if (existing !== null) {
      return existing;
    }
    yield* claim(ref, composition, count);
    return yield* records.get(ref);
  });

  const generate = Effect.fn('Bulk.generate')(function* (ref: GenerationRef, count: number) {
    yield* domain(() => {
      return requireBulkRequest(ref, count);
    });
    const found = yield* findOrClaim(ref, count);
    const batch = yield* domain(() => {
      return requireResumableBatch(found, count);
    });
    const jobs = yield* loadMembers(batch);
    const unsubmitted = bulkMembers(batch, jobs).filter((member) => {
      return member.job === null;
    });
    for (const member of Array.take(unsubmitted, BULK_WORK_PER_CALL)) {
      yield* load(ref);
      yield* generations.generate(member.ref, {
        composition: batch.composition,
        id: ref.requestId,
        index: member.index + 1,
      });
    }
    return yield* project(batch);
  });

  const pollMember = Effect.fn('Bulk.pollMember')(function* (member: BulkMember) {
    const outcome = yield* Effect.result(generations.poll(member.ref, MEMBER_POLL_TIMEOUT_MS));
    return Result.mapError(outcome, (failure) => {
      return { index: member.index + 1, message: failure.message };
    });
  });

  const poll = Effect.fn('Bulk.poll')(function* (ref: GenerationRef, requestedCursor?: number) {
    const cursor = yield* domain(() => {
      return requirePollCursor(requestedCursor ?? 0);
    });
    const batch = yield* load(ref);
    const jobs = yield* loadMembers(batch);
    const pending = Array.rotate(bulkMembers(batch, jobs), -cursor).filter((member) => {
      return isGenerationPending(member.job?.toJSON().status);
    });
    const selected = Array.take(pending, BULK_WORK_PER_CALL);
    const outcomes = yield* Effect.forEach(selected, pollMember, { concurrency: 1 });
    const detail = yield* project(batch);
    return {
      ...detail,
      next_poll_cursor: nextPollCursor(selected, batch.count),
      poll_errors: Array.getFailures(outcomes),
    };
  });

  const refreshMember = Effect.fn('Bulk.refreshMember')(function* (ref: GenerationRef) {
    const job = yield* records.get(ref);
    if (job === null || job.isBulk) {
      return;
    }
    const batchId = job.toJSON().batch_id;
    if (!isPresentText(batchId)) {
      return;
    }
    const batch = yield* load(new GenerationRef(ref.draftId, batchId), true);
    if (batch.deleted) {
      return;
    }
    yield* project(batch);
  });

  const deleteItem = Effect.fn('Bulk.deleteItem')(function* (ref: GenerationRef) {
    const deletion = yield* generations.deleteGeneration(ref);
    yield* refreshMember(ref);
    return deletion;
  });

  const removeMember = Effect.fn('Bulk.removeMember')(function* (batchRef: GenerationRef, member: GenerationRef, index: number) {
    const job = yield* records.get(member);
    if (job !== null) {
      yield* generations.deleteGeneration(member);
      return;
    }
    const deletedAt = yield* time.timestamp;
    yield* records.save(
      new Generation({
        batch_id: batchRef.requestId,
        batch_index: index + 1,
        deleted_at: deletedAt,
        draft_id: member.draftId,
        id: member.requestId,
        status: 'Deleted',
      }),
    );
  });

  const remove = Effect.fn('Bulk.delete')(function* (ref: GenerationRef) {
    const batch = yield* load(ref, true);
    batch.delete(yield* time.timestamp);
    yield* records.save(batch);
    for (const [index, member] of batch.members.entries()) {
      yield* removeMember(ref, member, index);
    }
    return { ...ref.toJSON(), count: batch.count, deleted: true, kind: 'bulk', status: 'Deleted' };
  });

  return { delete: remove, deleteItem, generate, poll, refreshMember, status };
});

/** Submits, polls and deletes explicitly requested generation groups in bounded slices. */
export class BulkService extends Context.Service<BulkService, Effect.Success<typeof make>>()('Studio/Bulk') {
  static readonly layer = Layer.effect(BulkService, make);
}
