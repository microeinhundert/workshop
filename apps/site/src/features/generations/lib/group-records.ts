import { Effect, flow, Option, Result, Struct } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { saveLiveRecord } from '#src/features/generations/lib/live-records.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationGroup } from '#src/features/generations/model/generation-group.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { type GenerationRecord, isSingleGeneration, requireGenerationGroup, requireSingleGeneration } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';

/**
 * How many member records are read from storage at once.
 */
const MEMBER_LOOKUP_CONCURRENCY = 6;

/**
 * The collaborators the record steps share: draft access, which every load checks first, and domain events, which
 * announce every change.
 */
export interface RecordServices {
  readonly draftAccess: (typeof DraftAccess)['Service'];
  readonly events: (typeof GenerationEvents)['Service'];
}

/**
 * Fails unless the record is a group, and, unless deleted groups are allowed, one that is still visible.
 */
const requireGroup = (found: Option.Option<GenerationRecord>, includeDeleted: boolean) => {
  return Result.gen(function* () {
    const record = yield* requireGeneration(found, 'Generation group not found');
    const group = yield* requireGenerationGroup(record);

    if (!includeDeleted) {
      yield* requireVisibleGeneration(group);
    }

    return group;
  });
};

/**
 * Loads a group after confirming its draft is accessible, optionally including deleted groups.
 */
export const loadGroup = Effect.fn('Generations.loadGroup')(function* (draftAccess: RecordServices['draftAccess'], ref: GenerationRef, includeDeleted?: boolean) {
  yield* draftAccess.composition(ref.draftId);
  const generations = yield* Generations;
  const found = yield* generations.get(ref);

  return yield* domain(() => {
    return requireGroup(found, includeDeleted ?? false);
  });
});

/**
 * Loads one member generation, absent when it was not submitted yet.
 */
const loadMember = Effect.fn('Generations.loadMember')(function* (ref: GenerationRef) {
  const generations = yield* Generations;
  const record = yield* generations.get(ref);

  return yield* Effect.transposeOption(Option.map(record, flow(requireSingleGeneration, Effect.fromResult)));
});

/**
 * Loads all member generations of a group in member order.
 */
export const loadMembers = (group: GenerationGroup) => {
  return Effect.forEach(
    group.memberRefs,
    (ref) => {
      return loadMember(ref);
    },
    {
      concurrency: MEMBER_LOOKUP_CONCURRENCY,
    },
  );
};

/**
 * Recomputes, saves and announces the group summary from its members, failing when the group was deleted meanwhile.
 */
export const projectGroup = Effect.fn('Generations.projectGroup')(function* (events: RecordServices['events'], group: GenerationGroup) {
  const jobs = yield* loadMembers(group);
  const observed = group.observe(jobs);
  yield* saveLiveRecord(observed);

  const detail = observed.detail(jobs);
  yield* events.publish(
    GenerationEventSchema.cases.GroupProgressed.make({
      counts: detail.counts,
      ref: group.ref,
    }),
  );

  return detail;
});

/**
 * Re-projects the group a generation belongs to after the generation changed, so the group's listing stays current
 * without the group being polled itself. Individual generations and deleted groups are left alone.
 */
export const refreshGroupOf = Effect.fn('Generations.refreshGroupOf')(function* (services: RecordServices, ref: GenerationRef) {
  const generations = yield* Generations;
  const job = yield* generations.get(ref);
  const groupId = Option.flatMapNullishOr(Option.filter(job, isSingleGeneration), Struct.get('batchId'));

  if (Option.isNone(groupId)) {
    return;
  }

  const group = yield* loadGroup(
    services.draftAccess,
    GenerationRefSchema.make({
      draftId: ref.draftId,
      requestId: groupId.value,
    }),
    true,
  );

  if (group.isDeleted) {
    return;
  }

  yield* projectGroup(services.events, group);
});
