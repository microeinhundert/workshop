import { Effect, Option, Result } from 'effect';

import type { DraftAccess } from '#src/features/drafts/lib/draft-access.ts';
import { findAddressedRecord } from '#src/features/generations/lib/addressed-record.ts';
import { saveLiveRecord } from '#src/features/generations/lib/live-records.ts';
import { type GenerationEvents, GenerationEventSchema } from '#src/features/generations/model/generation-events.ts';
import type { GenerationGroup, GroupMembers } from '#src/features/generations/model/generation-group.ts';
import { requireGeneration, requireVisibleGeneration } from '#src/features/generations/model/generation-guards.ts';
import { type GenerationRecord, requireGenerationGroup } from '#src/features/generations/model/generation-record.ts';
import { Generations } from '#src/features/generations/model/generation-repository.ts';
import { GroupMemberships } from '#src/features/generations/model/group-membership-repository.ts';
import { isSameSavedProjection } from '#src/features/generations/model/group-projection.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';
import { ignoreCauseLogged } from '#src/shared/lib/logged-failures.ts';
import { type GenerationRef, GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import type { StudioFailure } from '#src/shared/model/studio-failures.ts';

/**
 * How many more times a projection saves a group's summary after its first save, each time because a member changed
 * while the summary before was being saved. A change to a member is followed by a projection of its own, so only
 * that many changes landing inside one projection's saves leave the summary to the next projection.
 */
const MAX_PROJECTION_ROUNDS = 3;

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
  const found = yield* findAddressedRecord(draftAccess, ref);

  return yield* domain(() => {
    return requireGroup(found, includeDeleted ?? false);
  });
});

/**
 * Loads the members of a group in the order they were created.
 */
export const loadMembers = Effect.fn('Generations.loadMembers')((group: GenerationGroup) => {
  return GroupMemberships.use((groupMemberships) => {
    return groupMemberships.members(group.ref);
  });
});

/**
 * Saves the summary projected from the members, reads the members again and answers the members as that last read
 * found them: the save of a summary replaces whatever summary is stored, so of two projections the one that read the
 * members first may save last. The save is settled when the members still project to what it saved, so the answer is
 * the members the stored summary was projected from; otherwise the summary is saved again from the members as they
 * are now, until the rounds are spent, which logs `group_summary_unsettled`, leaves the summary to the next
 * projection and answers the members of that last read (`tooling/models/GroupSummary.tla`). The summary compared is
 * the one that stands after the save, the saved one or the stored one the save kept.
 */
const saveSummary = Effect.fnUntraced(function* (group: GenerationGroup, members: GroupMembers, roundsLeft: number): Effect.fn.Return<GroupMembers, StudioFailure, Generations | GroupMemberships> {
  const observed = group.observe(members);
  const standing = yield* saveLiveRecord(observed);

  const stored = yield* domain(() => {
    return requireGenerationGroup(standing.record);
  });

  const current = yield* loadMembers(group);

  if (isSameSavedProjection(stored.projection, group.observe(current).projection)) {
    return current;
  }

  if (roundsLeft === 0) {
    yield* Effect.logWarning('group_summary_unsettled').pipe(
      Effect.annotateLogs({
        requestId: group.requestId,
      }),
    );

    return current;
  }

  return yield* saveSummary(group, current, roundsLeft - 1);
});

/**
 * Recomputes, saves and announces the group summary from its members, failing when the group was deleted meanwhile.
 * The summary that stands when no change to a member is in flight is the one the members project to (`saveSummary`).
 */
export const projectGroup = Effect.fn('Generations.projectGroup')(function* (events: RecordServices['events'], group: GenerationGroup) {
  const loaded = yield* loadMembers(group);
  const members = yield* saveSummary(group, loaded, MAX_PROJECTION_ROUNDS);
  const observed = group.observe(members);
  const detail = observed.detail(members);
  yield* events.publish(
    GenerationEventSchema.cases.GroupProgressed.make({
      counts: detail.counts,
      ref: group.ref,
    }),
  );

  return detail;
});

/**
 * The group a generation belongs to, deleted or not, unless it is an individual generation. The caller has already
 * confirmed the generation's draft, so the group is read directly.
 */
export const groupOf = Effect.fn('Generations.groupOf')(function* (ref: GenerationRef) {
  const groupMemberships = yield* GroupMemberships;
  const groupId = yield* groupMemberships.groupOf(ref);

  if (Option.isNone(groupId)) {
    return Option.none<GenerationGroup>();
  }

  const generations = yield* Generations;

  const found = yield* generations.get(
    GenerationRefSchema.make({
      draftId: ref.draftId,
      requestId: groupId.value,
    }),
  );

  const group = yield* domain(() => {
    return requireGroup(found, true);
  });

  return Option.some(group);
});

/**
 * The group a generation belongs to, unless it is an individual generation or its group was deleted. The caller has
 * already confirmed the generation's draft (`groupOf`).
 */
export const liveGroupOf = Effect.fn('Generations.liveGroupOf')(function* (ref: GenerationRef) {
  const group = yield* groupOf(ref);

  return Option.filter(group, (candidate) => {
    return !candidate.isDeleted;
  });
});

/**
 * Re-projects the group a generation belongs to after the generation changed, so the group's listing stays current
 * without the group being polled itself; individual generations and deleted groups are left alone.
 */
export const refreshGroupOf = Effect.fn('Generations.refreshGroupOf')(function* (services: RecordServices, ref: GenerationRef) {
  const group = yield* liveGroupOf(ref);

  if (Option.isNone(group)) {
    return;
  }

  yield* projectGroup(services.events, group.value);
});

/**
 * Brings the group of a member up to date after a change that failed or was interrupted; a summary that cannot be
 * saved then is left to the next status read.
 */
export const salvage = <Failure, Requirements>(refresh: Effect.Effect<unknown, Failure, Requirements>) => {
  return refresh.pipe(ignoreCauseLogged(Effect.logWarning('group_summary_salvage_failed')));
};

/**
 * Makes a change to members of the group and the group's saved summary one operation: a change that fails or is
 * interrupted still saves the summary from the members as they then are. A change that succeeds saves it with
 * `projectGroup`, which answers the detail.
 */
export const keepingGroup = (events: RecordServices['events'], group: GenerationGroup) => {
  return <Success, Failure, Requirements>(change: Effect.Effect<Success, Failure, Requirements>) => {
    return change.pipe(
      Effect.onError(() => {
        return salvage(projectGroup(events, group));
      }),
    );
  };
};

/**
 * Saves the summary of a generation's group when a change to the generation fails or is interrupted, leaving what a
 * successful change does to its group to the caller.
 */
export const salvagingGroupOf = (services: RecordServices, ref: GenerationRef) => {
  return <Success, Failure, Requirements>(change: Effect.Effect<Success, Failure, Requirements>) => {
    return change.pipe(
      Effect.onError(() => {
        return salvage(refreshGroupOf(services, ref));
      }),
    );
  };
};

/**
 * Makes a change to a generation and the saved summary of the group it belongs to, if it belongs to one, one
 * operation: the summary is saved after the change, also when it fails or is interrupted.
 */
export const keepingGroupOf = (services: RecordServices, ref: GenerationRef) => {
  return <Success, Failure, Requirements>(change: Effect.Effect<Success, Failure, Requirements>) => {
    return change.pipe(
      salvagingGroupOf(services, ref),
      Effect.tap(() => {
        return refreshGroupOf(services, ref);
      }),
    );
  };
};
