import { UiSchema } from '@effect/ui';
import { Schema } from 'effect';

import { ListingAnswersSchema } from '#src/shared/ui/listing-answers.ts';

/**
 * What the groups page is told: its listing query wrote a result, and "Try again" was pressed after the listing failed. A settled page after the first one swaps in under a
 * view transition, so a folder that left the listing fades out while the others glide to their new places; the
 * browser host skips it under reduced motion.
 */
export const GroupsPageMessage = UiSchema.TaggedEnum({
  ChangedGroups: {},
  ClickedRetry: {},
});

/**
 * The groups page's UI state: how often its listing query has answered with a page, `never`, `once` or `again`. The
 * groups of the first page shown are simply there; a group that joins a later one rises into place.
 */
export const GroupsPageModel = Schema.Struct({
  listed: ListingAnswersSchema,
});
