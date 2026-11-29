import { Query } from '@effect/ui';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { SnapshotPageSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Duration, Function, Option } from 'effect';

import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * How long a page of the gallery stays fresh: as long as the Worker caches a provider's search.
 */
const SEARCH_FRESHNESS = Duration.minutes(10);

/**
 * The Snapshot Finder's gallery as one growing list: each page of the search appends to the snapshots shown, a
 * snapshot that a later page repeats is shown once, and the list ends when a page has no next cursor.
 */
export class SearchSnapshots extends Query.InfiniteService<SearchSnapshots>()('@studio/site/features/snapshots/client/snapshot-queries/SearchSnapshots', {
  cursor: SnapshotCursorSchema,
  error: CallFailureSchema,
  items: (page) => {
    return page.snapshots;
  },
  key: (snapshot) => {
    return snapshot.id;
  },
  next: (lastPage) => {
    return Option.fromUndefinedOr(lastPage.nextCursor);
  },
  page: SnapshotPageSchema,
  staleTime: SEARCH_FRESHNESS,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((client) => {
      return (_args, cursor) => {
        return client.SearchSnapshots(
          Option.match(cursor, {
            onNone: Function.constant({}),
            onSome: (start) => {
              return {
                cursor: start,
              };
            },
          }),
        );
      };
    }),
  );
}
