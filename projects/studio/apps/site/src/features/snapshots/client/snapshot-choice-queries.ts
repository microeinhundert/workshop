import { Query } from '@effect/ui';
import { Duration } from 'effect';

import { SnapshotFavoritesSchema, SnapshotPreferencesSchema, SnapshotRejectionsSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SNAPSHOT_FAVORITES_TAG, SNAPSHOT_PREFERENCES_TAG, SNAPSHOT_REJECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';
import { CallFailureSchema } from '#src/shared/model/call-failure.ts';

/**
 * The snapshots the person saved as favorites, newest first, with their attribution record, rating and notes. It stays
 * fresh until a command that favorites, unfavorites or rates invalidates its tag.
 */
export class ListSnapshotFavorites extends Query.Service<ListSnapshotFavorites>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-choice-queries/ListSnapshotFavorites', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotFavoritesSchema,
  tags: [SNAPSHOT_FAVORITES_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.ListSnapshotFavorites();
      };
    }),
  );
}

/**
 * The ids of the snapshots the person rejected, which the gallery leaves out.
 */
export class ListSnapshotRejections extends Query.Service<ListSnapshotRejections>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-choice-queries/ListSnapshotRejections', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotRejectionsSchema,
  tags: [SNAPSHOT_REJECTIONS_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.ListSnapshotRejections();
      };
    }),
  );
}

/**
 * The search defaults the person saved, the filters' own defaults while none are saved: the filters a search applies
 * when its address names none.
 */
export class ReadSnapshotPreferences extends Query.Service<ReadSnapshotPreferences>()('@microeinhundert/studio-site/features/snapshots/client/snapshot-choice-queries/ReadSnapshotPreferences', {
  error: CallFailureSchema,
  staleTime: Duration.infinity,
  success: SnapshotPreferencesSchema,
  tags: [SNAPSHOT_PREFERENCES_TAG],
}) {
  /**
   * The query answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return () => {
        return studioRpcClient.SnapshotPreferences();
      };
    }),
  );
}
