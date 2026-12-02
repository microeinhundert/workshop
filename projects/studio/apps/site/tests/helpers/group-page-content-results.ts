import { LookupTable } from '@microeinhundert/effect-kit';
import { Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { GroupStateSchema } from '#src/features/generations/model/group-views.ts';
import { OperationError } from '#src/shared/model/studio-failures.ts';
import { counts, group } from '#tests/helpers/group-states.ts';

/**
 * A settled group of one ready image, the image without a preview.
 */
const LOADED = group({
  count: 1,
  counts: counts({
    ready: 1,
  }),
  items: [
    {
      draftId: group().draftId,
      error: Option.none(),
      index: 1,
      requestId: group().requestId,
      status: 'Ready',
    },
  ],
});

/**
 * A group that has no images yet.
 */
const EMPTY = group({
  count: 0,
  counts: counts({}),
});

/**
 * The states of the group's queries the content is drawn for.
 */
export const ContentState = Schema.Literals(['empty', 'failed', 'loaded', 'loading']);

/**
 * The result of the group's queries in each state the content is drawn for.
 */
export const CONTENT_RESULTS = LookupTable.make<typeof ContentState.Type, AsyncResult.AsyncResult<typeof GroupStateSchema.Type, OperationError>>({
  empty: AsyncResult.success(EMPTY),
  failed: AsyncResult.fail(
    OperationError.make({
      message: 'Studio could not load the group',
    }),
  ),
  loaded: AsyncResult.success(LOADED),
  loading: AsyncResult.initial(),
});
