import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { SnapshotCollectionMembersSchema, SnapshotCollectionRequestSchema, SnapshotCollectionsSchema, SnapshotMembershipsRequestSchema, SnapshotMembershipsSchema } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SNAPSHOT_COLLECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * The collections the person made, newest first, with the number of snapshots in each. It stays fresh until a save of
 * a collection invalidates its tag.
 */
export class ListSnapshotCollections extends Query.Service<ListSnapshotCollections>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-collection-queries/ListSnapshotCollections', {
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
export class ListSnapshotCollectionMembers extends Query.Service<ListSnapshotCollectionMembers>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-collection-queries/ListSnapshotCollectionMembers', {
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
 * The collections one snapshot is in, which the lightbox reads to mark the collections of the snapshot it shows.
 */
export class ListSnapshotMemberships extends Query.Service<ListSnapshotMemberships>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-collection-queries/ListSnapshotMemberships', {
  args: SnapshotMembershipsRequestSchema,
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
      return (request) => {
        return studioRpcClient.ListSnapshotMemberships(request);
      };
    }),
  );
}
