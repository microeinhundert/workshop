import { Effect, Option, Stream, Tuple } from 'effect';

import { COUNT_OPERATION, SEARCH_OPERATION } from '#src/features/tracker/model/tracker-operations.ts';
import { callExternal } from '#src/shared/api/external-call.ts';
import { callOrFallback } from '#src/shared/lib/operation-fallback.ts';
import type { ExternalExecutable } from '#src/shared/model/protocol-message.ts';

/**
 * How many issues one `search` page asks for when the kit counts by paging.
 */
const PAGE_SIZE = 100;

/**
 * Counts the issues that match a query page by page through `search`, for a tracker without `count`.
 */
const countBySearch = (tracker: ExternalExecutable, query: string) => {
  return Stream.paginate(Option.none<string>(), (cursor) => {
    return Effect.map(
      callExternal(tracker, SEARCH_OPERATION, {
        cursor,
        fields: [],
        limit: PAGE_SIZE,
        query,
      }),
      (page) => {
        return Tuple.make(page.issues, Option.map(page.nextCursor, Option.some));
      },
    );
  }).pipe(Stream.runCount);
};

/**
 * How many issues of the tracker match the query: its `count`, or, when the tracker does not support `count`, the
 * issues of every page of its `search`.
 */
export const countIssues = Effect.fn('countIssues')(function* (tracker: ExternalExecutable, query: string) {
  const counted = yield* callOrFallback(
    tracker,
    {
      input: {
        query,
      },
      operation: COUNT_OPERATION,
    },
    Effect.map(countBySearch(tracker, query), (count) => {
      return {
        count,
      };
    }),
  );

  return counted.count;
});
