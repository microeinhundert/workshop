import { UiSchema } from '@effect/ui';
import { type DateTime, Schema } from 'effect';

import { ViewerZoneSchema } from '#src/shared/client/viewer-zone.ts';
import { ListingAnswersSchema } from '#src/shared/ui/listing-answers.ts';

/**
 * What the groups page is told: its listing query wrote a result, "Try again" was pressed after the listing failed, the
 * groups that generate are due for a poll, that poll ended, and the browser told the viewer's time zone. A settled page
 * after the first one swaps in under a view transition, so a folder that left the listing fades out while the others
 * glide to their new places; the browser host skips it under reduced motion.
 */
export const GroupsPageMessage = UiSchema.TaggedEnum({
  ChangedGroups: {},
  ClickedRetry: {},
  CompletedPollGroups: {},
  ResolvedZone: {
    zone: Schema.TimeZone,
  },
  TickedGroupsFollow: {},
});

/**
 * The groups page's UI state: whether a poll of the groups that generate runs, the viewer's time zone (`zone`), which
 * the folders' days are told in once the browser knows it, and how often its listing query has answered with a page,
 * `never`, `once` or `again`. The groups of the first page shown are simply there; a group that joins a later one rises
 * into place.
 */
export const GroupsPageModel = Schema.Struct({
  isPolling: Schema.Boolean,
  listed: ListingAnswersSchema,
  zone: ViewerZoneSchema,
});

/**
 * The page's message for the viewer's time zone, as the browser told it.
 */
export const resolvedZone = (zone: DateTime.TimeZone) => {
  return GroupsPageMessage.ResolvedZone({
    zone,
  });
};
