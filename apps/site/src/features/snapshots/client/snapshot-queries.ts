import { Query } from '@effect/ui';
import { SnapshotCursorSchema } from '@studio/image-search/shared/model/snapshot-cursor.ts';
import { SnapshotDetailSchema } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { SnapshotFiltersSchema } from '@studio/image-search/shared/model/snapshot-filters.ts';
import { originKeyOf } from '@studio/image-search/shared/model/snapshot-origins.ts';
import { SnapshotPageSchema } from '@studio/image-search/shared/model/snapshot-page.ts';
import { Duration, Function, Option } from 'effect';

import { SnapshotDetailRequestSchema } from '#src/features/snapshots/model/snapshot-detail-request.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * The Snapshot Finder's gallery for a set of filters as one growing list: each page of the search appends to the snapshots shown, a
 * photograph that a later page repeats, or that another provider lists too, is shown once (keyed by its origin), and the list ends when a page has no next cursor or stalled: a stalled page carries the cursor it was given, which the list never asks twice, so it
 * ends there until the walk restarts. The pages stay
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
    if (lastPage.scan.stalled) {
      return Option.none();
    }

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

/**
 * The detail of the snapshot its arguments name, fetched from its provider only when the lightbox opens it: the grid
 * never loads an original or a detail. A snapshot's detail does not change while the page lives.
 */
export class SnapshotDetail extends Query.Service<SnapshotDetail>()('@studio/site/features/snapshots/client/snapshot-queries/SnapshotDetail', {
  args: SnapshotDetailRequestSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotDetailSchema,
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (request) => {
        return studioRpcClient.SnapshotDetail(request);
      };
    }),
  );
}
