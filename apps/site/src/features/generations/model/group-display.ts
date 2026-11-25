import { Array, DateTime, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerationReady } from '#src/features/generations/model/generation-status.ts';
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
 * What a group's title and day read from: its creation time and the counts of its members, as its page and its
 * folder both carry them.
 */
type GroupFacts = Pick<GroupState, 'count' | 'counts' | 'created'>;

/**
 * How the day a group was made reads: the day of the month, the short month and the year.
 */
const DAY_FORMAT = {
  day: 'numeric',
  locale: 'en-US',
  month: 'short',
  year: 'numeric',
} satisfies Intl.DateTimeFormatOptions & {
  readonly locale: string;
};

/**
 * Whether more images can be added to a group: every group but a deleted one.
 */
export const acceptsAdditions = (group: GroupState) => {
  return group.status !== 'Deleted';
};

/**
 * Whether a member is a live generation, which can be starred and deleted.
 */
export const isLiveMember = (item: GroupItem) => {
  return item.status !== 'Deleted';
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
 * The note of a group that has settled, when its outcome needs one: uncertain submissions, failures or deletion; a
 * group whose images are all ready needs none, since its summary says so.
 */
const settledNotice = (group: GroupState): Option.Option<string> => {
  const { counts } = group;

  if (counts.unknown > 0) {
    return Option.some('Some submissions need attention. Their outcome is uncertain; do not submit them again.');
  }

  if (counts.failed > 0) {
    return Option.some(`${counts.failed} unsuccessful. Failed images are not retried automatically.`);
  }

  if (counts.deleted === group.count) {
    return Option.some('All images in this group have been deleted.');
  }

  return Option.none();
};

/**
 * The short note on where a group stands, when it has one: an empty group, failed checks and active generation come
 * before the settled outcome.
 */
export const groupNotice = (group: GroupState): Option.Option<string> => {
  if (group.count === 0) {
    return Option.some('This group has no images yet.');
  }

  if (Option.exists(Option.fromUndefinedOr(group.pollErrors), Array.isReadonlyArrayNonEmpty)) {
    return Option.some('Some status checks failed. Checking again…');
  }

  if (group.polling.continuePolling) {
    return Option.some(`${group.counts.ready} of ${group.count} ready`);
  }

  return settledNotice(group);
};

/**
 * The title of a group on its page and its folder: how many images it holds, the deleted ones left out. A group is
 * never titled by its prompt, which its page shows as the shared composition.
 */
export const groupTitle = (group: Pick<GroupFacts, 'count' | 'counts'>) => {
  return countedNoun(group.count - group.counts.deleted, 'image');
};

/**
 * The day a group was made, as its page and its folder read it.
 */
export const groupDay = (group: Pick<GroupFacts, 'created'>) => {
  return DateTime.formatUtc(group.created, DAY_FORMAT);
};

/**
 * The one-line summary under a group's title: the day it was made, how many images are ready and its resolution.
 */
export const groupSummary = (group: GroupState) => {
  return `${groupDay(group)} · ${group.counts.ready} ready · ${group.resolution} resolution`;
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
