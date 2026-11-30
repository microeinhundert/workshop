import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { SnapshotCollectionMembersSchema, SnapshotCollectionRequestSchema, SnapshotCollectionsSchema, SnapshotMembershipsSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SNAPSHOT_COLLECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * The collections the person made, newest first, with the number of snapshots in each. It stays fresh until a save of
 * a collection invalidates its tag.
 */
export class ListSnapshotCollections extends Query.Service<ListSnapshotCollections>()('@studio/site/features/snapshots/client/snapshot-collection-queries/ListSnapshotCollections', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotCollectionsSchema,
  tags: [SNAPSHOT_COLLECTIONS_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.ListSnapshotCollections();
      };
    }),
  );
}

/**
 * One collection with its snapshots, newest first, with the finder's record of each.
 */
export class ListSnapshotCollectionMembers extends Query.Service<ListSnapshotCollectionMembers>()('@studio/site/features/snapshots/client/snapshot-collection-queries/ListSnapshotCollectionMembers', {
  args: SnapshotCollectionRequestSchema,
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotCollectionMembersSchema,
  tags: [SNAPSHOT_COLLECTIONS_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (request) => {
        return studioRpcClient.ListSnapshotCollectionMembers(request);
      };
    }),
  );
}

/**
 * Which snapshots are in which collections, which the lightbox reads to mark the collections of the snapshot it shows.
 */
export class ListSnapshotMemberships extends Query.Service<ListSnapshotMemberships>()('@studio/site/features/snapshots/client/snapshot-collection-queries/ListSnapshotMemberships', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotMembershipsSchema,
  tags: [SNAPSHOT_COLLECTIONS_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.ListSnapshotMemberships();
      };
    }),
  );
}
