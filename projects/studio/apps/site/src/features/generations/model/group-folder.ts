import { type DateTime, Number, type Option } from 'effect';

import { groupDay, groupTitle } from '#src/features/generations/model/group-display.ts';
import type { GroupCardSchema } from '#src/features/generations/model/listing-views.ts';

/**
 * A group as the groups page lists it.
 */
type GroupCard = typeof GroupCardSchema.Type;

/**
 * The most images a folder's stack draws: the cover and two behind it.
 */
const MAX_STACK_DEPTH = 3;

/**
 * What tells a group's folder apart from every other on the page: its draft and the request that started it, since
 * groups of different drafts can share a request id.
 */
export const folderKey = (card: GroupCard) => {
  return `${card.draftId}-${card.requestId}`;
};

/**
 * Whether a group's members are still generating, so its folder shows a spinner.
 */
export const isFolderGenerating = (card: GroupCard) => {
  return card.status === 'Generating';
};

/**
 * What a group's folder says under its title: how many of its images are ready while it generates, otherwise the
 * day it was made in the viewer's zone, or in UTC while that is not known.
 */
export const folderSummary = (card: GroupCard, zone: Option.Option<DateTime.TimeZone>) => {
  if (isFolderGenerating(card)) {
    return `${card.counts.ready} of ${card.count} ready`;
  }

  return groupDay(card, zone);
};

/**
 * The name a folder's link is read by: that it is a group, how many images it holds and its summary.
 */
export const folderName = (card: GroupCard, zone: Option.Option<DateTime.TimeZone>) => {
  return `Group of ${groupTitle(card)}, ${folderSummary(card, zone)}`;
};

/**
 * How many images a folder's stack draws, so it reads as the pile it is: one per image the group holds, the deleted
 * ones left out, from a single image up to the cover and two behind it.
 */
export const stackDepth = (card: GroupCard) => {
  return Number.clamp(card.count - card.counts.deleted, {
    maximum: MAX_STACK_DEPTH,
    minimum: 1,
  });
};
