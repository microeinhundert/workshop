import { Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { isGenerating, latestGroupResult } from '#src/features/generations/model/group-display.ts';
import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { groupPageContentProps } from '#src/features/results/ui/group-page/group-page-content.ts';
import type { GroupPageModel } from '#src/features/results/ui/group-page/group-page-messages.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';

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
 * Whether the page follows the group's progress: once the user asked to, and for as long as its saved state
 * generates.
 */
export const followsProgress = (model: typeof GroupPageModel.Type, saved: GroupResult) => {
  return model.isFollowRequested || Option.exists(AsyncResult.value(saved), isGenerating);
};

/**
 * The props of the page's content for its queries: the latest group they hold, fetched again while either waits.
 */
export const contentOf = ({ progress, saved }: GroupPageQueries) => {
  return groupPageContentProps(latestGroupResult(saved, progress), saved.waiting || progress.waiting);
};
