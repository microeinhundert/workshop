import { Subscription } from '@effect/ui';
import { Option, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerating, latestGroupResult } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { groupPageContentProps } from '#src/pages/groups/group-page/group-page-content.ts';
import { GroupPageEvents, type GroupPageModel } from '#src/pages/groups/group-page/group-page-messages.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import type { ImageKey } from '#src/shared/model/image-key.ts';
import { lookupFailure } from '#src/shared/model/lookup-failure.ts';

/**
 * A result of a query of the group: its saved state, or its progress.
 */
type GroupResult = AsyncResult.AsyncResult<typeof GroupStateSchema.Type, StreamFailure>;

/**
 * The queries of the group's page, as its updates and its view read them: the saved group, and its progress.
 */
export interface GroupPageQueries {
  readonly progress: GroupResult;
  readonly saved: GroupResult;
}

/**
 * The name of the Subscription that tells the page its saved group generates.
 */
export const GENERATING_GROUP = 'generating-group';

/**
 * Tells the page, once it runs in the browser, that its saved group generates, so that it follows the group's
 * progress from then on; nothing once it follows, or while the saved group is not generating. A Subscription never
 * runs on the server, whose render shows the saved group without waiting for its first progress report.
 */
export const generatingGroup = <Msg>(model: typeof GroupPageModel.Type, saved: GroupResult, found: Msg) => {
  if (model.isFollowing || !Option.exists(AsyncResult.value(saved), isGenerating)) {
    return [];
  }

  return [
    Subscription.make(GENERATING_GROUP, [], () => {
      return Stream.make(found);
    }),
  ];
};

/**
 * The props of the page's content for its queries: the latest group they hold, fetched again while either waits, with
 * the image whose tile opened the viewer, which its grid keeps drawn.
 */
export const openedContentOf = ({ progress, saved }: GroupPageQueries, opener: Option.Option<ImageKey>) => {
  return groupPageContentProps(latestGroupResult(saved, progress), saved.waiting || progress.waiting, opener);
};

/**
 * The props of the page's content for its queries, for what reads only the group and not the viewer's opener.
 */
export const contentOf = (queries: GroupPageQueries) => {
  return openedContentOf(queries, Option.none());
};

/**
 * The page's report that the group could not be loaded, with the failure, while its queries failed before they held
 * the group; none while the page shows the group or its stand-in.
 */
export const failedLookup = ({ progress, saved }: GroupPageQueries) => {
  return Option.map(lookupFailure(latestGroupResult(saved, progress)), (failure) => {
    return GroupPageEvents.FailedLookup({
      failure,
    });
  });
};
