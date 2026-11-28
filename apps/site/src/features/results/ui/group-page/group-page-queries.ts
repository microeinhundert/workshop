import { Subscription } from '@effect/ui';
import { Cause, Option, Predicate, Schema, Stream } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerating, latestGroupResult } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { groupPageContentProps } from '#src/features/results/ui/group-page/group-page-content.ts';
import { GroupPageEvents, type GroupPageModel } from '#src/features/results/ui/group-page/group-page-messages.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import { StudioFailureSchema } from '#src/shared/model/studio-failures.ts';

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
 * The props of the page's content for its queries: the latest group they hold, fetched again while either waits.
 */
export const contentOf = ({ progress, saved }: GroupPageQueries) => {
  return groupPageContentProps(latestGroupResult(saved, progress), saved.waiting || progress.waiting);
};

/**
 * The tag of the Studio failure a cause ends with, or none for a failed request, an interruption or a defect.
 */
const studioFailureTag = (cause: Cause.Cause<StreamFailure>) => {
  return Option.getOrUndefined(
    Cause.findErrorOption(cause).pipe(
      Option.filter(Schema.is(StudioFailureSchema)),
      Option.map((failure) => {
        return failure._tag;
      }),
    ),
  );
};

/**
 * The page's report that the group could not be loaded, with the failure, while its queries failed before they held
 * the group; none while the page shows the group or its stand-in.
 */
export const failedLookup = (queries: GroupPageQueries) => {
  const group = latestGroupResult(queries.saved, queries.progress);

  if (!AsyncResult.isFailure(group) || !Predicate.isTagged(contentOf(queries), 'Failed')) {
    return Option.none();
  }

  return Option.some(
    GroupPageEvents.FailedLookupGroup({
      failure: studioFailureTag(group.cause),
    }),
  );
};
