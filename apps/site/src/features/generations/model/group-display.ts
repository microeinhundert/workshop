import { Array, Function, HashSet, Option, Record } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerationPending, isGenerationReady } from '#src/features/generations/model/generation-status.ts';
import type { GroupItemSchema, GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';

/**
 * A generation group's state.
 */
type GroupState = typeof GroupStateSchema.Type;

/**
 * A member of a generation group.
 */
type GroupItem = typeof GroupItemSchema.Type;

/**
 * Member statuses of no live generation, which offer no star and no delete button: already deleted, or not submitted
 * yet.
 */
const NOT_LIVE_STATUSES = HashSet.make('Deleted', 'Queued');

/**
 * Member statuses shown in the neutral tone besides those still generating: waiting to be submitted, being
 * submitted, or deleted.
 */
const NEUTRAL_STATUSES = HashSet.make('Deleted', 'Queued', 'Submitting');

/**
 * Explanations shown in place of a preview for members that have no image.
 */
const ITEM_STATUS_NOTES: Record.ReadonlyRecord<string, string> = {
  Deleted: 'This image was deleted.',
  Queued: 'Waiting to be submitted from your conversation.',
  Unknown: 'Submission outcome is uncertain. Do not resubmit this item.',
};

/**
 * Whether a member is a live generation, which can be starred and deleted.
 */
export const isLiveMember = (item: GroupItem) => {
  return !HashSet.has(NOT_LIVE_STATUSES, item.status);
};

/**
 * The finished image a member can preview, if it has one.
 */
export const previewUrl = (item: GroupItem) => {
  return Option.filter(Option.fromUndefinedOr(item.imageUrl), () => {
    return isGenerationReady(item.status);
  });
};

/**
 * The tone of a member's status pill: `ready` once its image is stored, `neutral` while it waits, generates or after
 * deletion, and `error` for every unsuccessful or uncertain outcome.
 */
export const memberTone = (item: GroupItem) => {
  if (isGenerationReady(item.status)) {
    return 'ready';
  }

  if (isGenerationPending(item.status) || HashSet.has(NEUTRAL_STATUSES, item.status)) {
    return 'neutral';
  }

  return 'error';
};

/**
 * Explains a member without an image: its provider error, a known status note, or that it is generating.
 */
export const itemStatusNote = (item: GroupItem) => {
  const note = Option.orElse(item.error, () => {
    return Record.get(ITEM_STATUS_NOTES, item.status);
  });

  return Option.getOrElse(note, Function.constant('Your image is being generated.'));
};

/**
 * Progress text for a group that has settled, reporting failures, uncertain submissions or deletion.
 */
const settledProgress = (group: GroupState) => {
  const { counts } = group;

  if (counts.unknown > 0) {
    return 'Some submissions need attention. Their outcome is uncertain; do not submit them again.';
  }

  if (counts.failed > 0) {
    return `${counts.ready} ready · ${counts.failed} unsuccessful. No failed items are retried automatically.`;
  }

  if (counts.deleted === group.count) {
    return 'All images in this group have been deleted.';
  }

  return 'Your group is ready.';
};

/**
 * How many images wait to be submitted, with the verb that agrees with the count: `1 image is`, `2 images are`.
 */
const queuedImages = (queued: number) => {
  if (queued === 1) {
    return '1 image is';
  }

  return `${queued} images are`;
};

/**
 * Progress text for a group: pending submissions, failed checks and active polling come before the settled outcome.
 */
export const groupProgressText = (group: GroupState) => {
  if (group.submissionRemaining) {
    return `${queuedImages(group.counts.queued)} queued. Continue your ChatGPT conversation to submit the remaining items.`;
  }

  if (Option.exists(Option.fromUndefinedOr(group.pollErrors), Array.isReadonlyArrayNonEmpty)) {
    return 'Some status checks could not complete. Saved images remain available; checking again…';
  }

  if (group.polling.continuePolling) {
    return `${group.counts.ready} of ${group.count} ready. Updating automatically…`;
  }

  return settledProgress(group);
};

/**
 * The one-line summary of a group: its size, how many images are ready and its resolution.
 */
export const groupSummary = (group: GroupState) => {
  return `${countedNoun(group.count, 'image')} · ${group.counts.ready} ready · ${group.resolution} resolution`;
};

/**
 * Whether the group's members are still generating, so its progress should be followed.
 */
export const isGenerating = (group: GroupState) => {
  return group.polling.continuePolling;
};

/**
 * The group a page shows: the latest known state (live progress once it has produced one, the saved state
 * otherwise), failed with the cause of the live progress's failure, or else the saved state's, whatever its kind.
 */
export const latestGroupResult = <Failure>(saved: AsyncResult.AsyncResult<GroupState, Failure>, progress: AsyncResult.AsyncResult<GroupState, Failure>): AsyncResult.AsyncResult<GroupState, Failure> => {
  const latest = Option.orElse(AsyncResult.value(progress), () => {
    return AsyncResult.value(saved);
  });

  const failing = Array.findFirst([progress, saved], AsyncResult.isFailure);

  if (Option.isSome(failing)) {
    return AsyncResult.failure(failing.value.cause, {
      previousSuccess: Option.map(latest, AsyncResult.success),
    });
  }

  return Option.match(latest, {
    onNone: () => {
      return AsyncResult.initial();
    },
    onSome: AsyncResult.success,
  });
};
