import { Array, Context, Effect, Layer, Option, pipe, Predicate, Result, Schema } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/guards';
import { DraftAccess } from '@/features/drafts/lib/draft-access';
import { DraftService } from '@/features/drafts/lib/draft-service';
import type { Composition } from '@/features/drafts/model/composition';
import { GenerationService } from '@/features/generations/lib/generation-service';
import { requireGeneration, requireVisibleGeneration } from '@/features/generations/lib/guards';
import {
  BulkGeneration,
  type BulkMembers,
  MAX_BULK_COUNT,
  requireBulkCount,
  requireBulkGeneration,
  requireMatchingBulkCount,
  requireSingleGeneration,
  requireUnreservedRequestId,
} from '@/features/generations/model/bulk-generation';
import { Generation, isGenerationPending } from '@/features/generations/model/generation';
import { type GenerationRecord, Generations } from '@/features/generations/model/ports';
import { domain } from '@/shared/lib/effects';
import { presentText } from '@/shared/lib/text';
import { ValidationError } from '@/shared/model/domain-errors';
import { GenerationRef } from '@/shared/model/identity';
import { Credentials, Ids, Time } from '@/shared/model/ports';

/**
 * Most members submitted or polled per call, keeping each request short while clients resume the rest.
 */
export const BULK_WORK_PER_CALL = 3;

/**
 * Shown when a group is requested before a BFL key was saved.
 */
const CONNECT_BFL = 'Connect BFL on the private setup page first';

/**
 * How many member records are read from storage at once.
 */
const MEMBER_LOOKUP_CONCURRENCY = 6;

/**
 * Provider timeout for one member check, short enough that a slice of members fits in one call.
 */
const MEMBER_POLL_TIMEOUT_MS = 5000;

/**
 * A group member with its position and its generation, absent while it was not submitted yet.
 */
interface BulkMember {
  index: number;
  job: Option.Option<Generation>;
  ref: GenerationRef;
}

/**
 * Whether a poll cursor names a valid member position.
 */
const isPollCursor = Schema.is(Schema.Int.check(Schema.isBetween({ maximum: MAX_BULK_COUNT - 1, minimum: 0 })));

/**
 * A member slot to remove while deleting its group.
 */
interface MemberRemoval {
  batchRef: GenerationRef;
  index: number;
  member: GenerationRef;
}

/**
 * Fails unless the poll cursor names a valid member position.
 */
const requirePollCursor = (cursor: number): Result.Result<number, ValidationError> => {
  if (!isPollCursor(cursor)) {
    return Result.fail(new ValidationError(`Bulk poll cursor must be an integer from 0 to ${MAX_BULK_COUNT - 1}`));
  }

  return Result.succeed(cursor);
};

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
 * Pairs each member reference with its position and loaded generation.
 */
const bulkMembers = (batch: BulkGeneration, jobs: BulkMembers): BulkMember[] => {
  return Array.map(batch.members, (ref, index) => {
    return { index, job: Option.flatten(Array.get(jobs, index)), ref };
  });
};

/**
 * Where the next poll should start: right after the last member checked, wrapping around the group, so
 * repeated polls cycle fairly through all members.
 */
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

/**
 * Resolves every port the group operations use, so each operation receives one dependency record.
 */
const loadDependencies = Effect.gen(function* () {
  return {
    credentials: yield* Credentials,
    draftAccess: yield* DraftAccess,
    drafts: yield* DraftService,
    generations: yield* GenerationService,
    ids: yield* Ids,
    records: yield* Generations,
    time: yield* Time,
  };
});

/**
 * The ports and services the group operations depend on.
 */
type BulkDependencies = Effect.Success<typeof loadDependencies>;

/**
 * Loads a group after confirming its draft is accessible, optionally including deleted groups.
 */
const loadBatch = Effect.fn('Bulk.load')(function* (dependencies: BulkDependencies, ref: GenerationRef, includeDeleted?: boolean) {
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
  const record = Option.fromNullOr(yield* dependencies.records.get(ref));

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
const loadMembers = (dependencies: BulkDependencies, batch: BulkGeneration) => {
  return Effect.forEach(
    batch.members,
    (ref) => {
      return loadMember(dependencies, ref);
    },
    { concurrency: MEMBER_LOOKUP_CONCURRENCY },
  );
};

/**
 * Recomputes and saves the group summary from its members, failing when the group was deleted meanwhile.
 */
const project = Effect.fn('Bulk.project')(function* (dependencies: BulkDependencies, batch: BulkGeneration) {
  const jobs = yield* loadMembers(dependencies, batch);
  batch.observe(jobs);
  const isSaved = yield* dependencies.records.save(batch);

  if (!isSaved) {
    const saved = yield* loadBatch(dependencies, batch.ref, true);
    yield* domain(() => {
      return requireVisibleGeneration(saved);
    });
  }

  return batch.detail(jobs);
});

/**
 * Creates and claims a new group after the same input, reference and BFL checks a single submission makes.
 * A concurrent claim of the same request ID wins silently.
 */
const claim = Effect.fn('Bulk.claim')(function* (dependencies: BulkDependencies, ref: GenerationRef, composition: Composition, count: number) {
  yield* domain(() => {
    return composition.generationInput();
  });
  yield* dependencies.drafts.loadReferences(composition.references);
  const key = yield* dependencies.credentials.get();
  yield* domain(() => {
    return requireBflConnection(key, CONNECT_BFL);
  });
  const memberIds = yield* Effect.replicateEffect(dependencies.ids.next, count);
  const now = yield* dependencies.time.timestamp;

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

  yield* claim(dependencies, ref, composition, count);

  return yield* dependencies.records.get(ref);
});

/**
 * Picks the next slice of members that were not submitted yet, in member order.
 */
const unsubmittedSlice = (batch: BulkGeneration, jobs: BulkMembers) => {
  return pipe(
    bulkMembers(batch, jobs),
    Array.filter((member) => {
      return Option.isNone(member.job);
    }),
    Array.take(BULK_WORK_PER_CALL),
  );
};

/**
 * Submits the next slice of unsubmitted members, re-checking before each one that the group was not
 * deleted.
 */
const submitNextMembers = Effect.fn('Bulk.submitNextMembers')(function* (dependencies: BulkDependencies, batch: BulkGeneration) {
  const jobs = yield* loadMembers(dependencies, batch);

  yield* Effect.forEach(
    unsubmittedSlice(batch, jobs),
    Effect.fnUntraced(function* (member) {
      yield* loadBatch(dependencies, batch.ref);
      yield* dependencies.generations.generate(member.ref, {
        composition: batch.composition,
        id: batch.ref.requestId,
        index: member.index + 1,
      });
    }),
    { discard: true },
  );
});

/**
 * Builds the operation that creates or resumes a group and submits its next slice of members.
 */
const generateOperation = (dependencies: BulkDependencies) => {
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

/**
 * Builds the operation that reports a group's current state without contacting BFL.
 */
const statusOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.status')(function* (ref: GenerationRef) {
    const batch = yield* loadBatch(dependencies, ref);
    const jobs = yield* loadMembers(dependencies, batch);

    return batch.detail(jobs);
  });
};

/**
 * Polls one member, turning its failure into a per-member error so one bad member cannot fail the whole
 * group poll.
 */
const pollMember = Effect.fn('Bulk.pollMember')(function* (dependencies: BulkDependencies, member: BulkMember) {
  const outcome = yield* Effect.result(dependencies.generations.poll(member.ref, MEMBER_POLL_TIMEOUT_MS));

  return Result.mapError(outcome, (failure) => {
    return { index: member.index + 1, message: failure.message };
  });
});

/**
 * Picks the next slice of pending members, starting at the cursor and wrapping around the group.
 */
const pendingSlice = (batch: BulkGeneration, jobs: BulkMembers, cursor: number) => {
  return pipe(
    Array.rotate(bulkMembers(batch, jobs), -cursor),
    Array.filter((member) => {
      return Option.exists(member.job, (job) => {
        return isGenerationPending(job.toJSON().status);
      });
    }),
    Array.take(BULK_WORK_PER_CALL),
  );
};

/**
 * Builds the operation that polls the next slice of pending members and returns the refreshed group with a
 * cursor for the following poll.
 */
const pollOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.poll')(function* (ref: GenerationRef, requestedCursor?: number) {
    const cursor = yield* domain(() => {
      return requirePollCursor(requestedCursor ?? 0);
    });

    const batch = yield* loadBatch(dependencies, ref);
    const jobs = yield* loadMembers(dependencies, batch);
    const selected = pendingSlice(batch, jobs, cursor);

    const outcomes = yield* Effect.forEach(
      selected,
      (member) => {
        return pollMember(dependencies, member);
      },
      { concurrency: 1 },
    );

    const detail = yield* project(dependencies, batch);

    return {
      ...detail,
      next_poll_cursor: nextPollCursor(selected, batch.count),
      poll_errors: Array.getFailures(outcomes),
    };
  });
};

/**
 * Re-projects the group a member belongs to after the member changed; individual generations and deleted
 * groups are left alone.
 */
const refreshMember = Effect.fn('Bulk.refreshMember')(function* (dependencies: BulkDependencies, ref: GenerationRef) {
  const job = yield* dependencies.records.get(ref);

  if (Predicate.isNull(job) || job.isBulk) {
    return;
  }

  const batchId = presentText(job.toJSON().batch_id);

  if (Option.isNone(batchId)) {
    return;
  }

  const batch = yield* loadBatch(dependencies, new GenerationRef(ref.draftId, batchId.value), true);

  if (batch.isDeleted) {
    return;
  }

  yield* project(dependencies, batch);
});

/**
 * Builds the operation that deletes one member and refreshes its group summary.
 */
const deleteItemOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.deleteItem')(function* (ref: GenerationRef) {
    const deletion = yield* dependencies.generations.deleteGeneration(ref);
    yield* refreshMember(dependencies, ref);

    return deletion;
  });
};

/**
 * Deletes one member of a deleted group. Members never submitted get a tombstone so a late resume cannot
 * submit them.
 */
const removeMember = Effect.fn('Bulk.removeMember')(function* (dependencies: BulkDependencies, { batchRef, index, member }: MemberRemoval) {
  const job = yield* dependencies.records.get(member);

  if (Predicate.isNotNull(job)) {
    yield* dependencies.generations.deleteGeneration(member);

    return;
  }

  const deletedAt = yield* dependencies.time.timestamp;
  yield* dependencies.records.save(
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

/**
 * Builds the operation that deletes a group and every member. Running BFL jobs are not cancelled.
 */
const deleteOperation = (dependencies: BulkDependencies) => {
  return Effect.fn('Bulk.delete')(function* (ref: GenerationRef) {
    const batch = yield* loadBatch(dependencies, ref, true);
    batch.delete(yield* dependencies.time.timestamp);
    yield* dependencies.records.save(batch);

    yield* Effect.forEach(
      batch.members,
      (member, index) => {
        return removeMember(dependencies, { batchRef: ref, index, member });
      },
      { discard: true },
    );

    return { ...ref.toJSON(), count: batch.count, deleted: true, kind: 'bulk', status: 'Deleted' };
  });
};

/**
 * Builds the group service from its dependencies.
 */
const make = Effect.gen(function* () {
  const dependencies = yield* loadDependencies;

  return {
    delete: deleteOperation(dependencies),
    deleteItem: deleteItemOperation(dependencies),
    generate: generateOperation(dependencies),
    poll: pollOperation(dependencies),
    refreshMember: (ref: GenerationRef) => {
      return refreshMember(dependencies, ref);
    },
    status: statusOperation(dependencies),
  };
});

/**
 * Submits, polls and deletes explicitly requested generation groups in bounded slices.
 */
export class BulkService extends Context.Service<BulkService, Effect.Success<typeof make>>()('Studio/Bulk') {
  static readonly layer = Layer.effect(BulkService, make);
}
