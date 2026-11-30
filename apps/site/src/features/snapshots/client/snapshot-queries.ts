import { Query } from '@effect/ui';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { SnapshotFiltersSchema } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { originKeyOf } from '@studio/image-search/shared/model/snapshot-origins.ts';
import { SnapshotPageSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Duration, Function, Option } from 'effect';

import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * The Snapshot Finder's gallery for a set of filters as one growing list: each page of the search appends to the snapshots shown, a
 * photograph that a later page repeats, or that another provider lists too, is shown once (keyed by its origin), and the list ends when a page has no next cursor. The pages stay
 * fresh while the list lives, as every Studio listing's do, since a refetch would search the provider again for every
 * page it holds.
 */
export class SearchSnapshots extends Query.InfiniteService<SearchSnapshots>()('@studio/site/features/snapshots/client/snapshot-queries/SearchSnapshots', {
  args: SnapshotFiltersSchema,
  cursor: SnapshotCursorSchema,
  error: CallFailureSchema,
  items: (page) => {
    return page.snapshots;
  },
  key: (snapshot) => {
    return originKeyOf(snapshot);
  },
  next: (lastPage) => {
    return Option.fromUndefinedOr(lastPage.nextCursor);
  },
  page: SnapshotPageSchema,
  staleTime: Duration.infinity,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (filters, cursor) => {
        return studioRpcClient.SearchSnapshots({
          ...Option.match(cursor, {
            onNone: Function.constant({}),
            onSome: (start) => {
              return {
                cursor: start,
              };
            },
          }),
          filters,
        });
      };
    }),
  );
}
