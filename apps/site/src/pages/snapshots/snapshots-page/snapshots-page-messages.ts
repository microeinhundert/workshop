import { UiSchema } from '@effect/ui';

/**
 * What the Snapshot Finder's page hears: its gallery asked for the next page, as the page scrolled to its end or as
 * "Show more" or "Try again" was pressed.
 */
export const SnapshotsPageMessage = UiSchema.TaggedEnum({
  RequestedMoreSnapshots: {},
});
