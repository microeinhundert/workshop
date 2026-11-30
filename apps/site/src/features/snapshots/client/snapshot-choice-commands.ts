import { Command } from '@effect/ui';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, DateTime, Effect, Option, Schema } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SnapshotPreferencesSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { SNAPSHOT_FAVORITES_TAG, SNAPSHOT_PREFERENCES_TAG, SNAPSHOT_REJECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import { StudioRpcClient } from '#src/shared/client/rpc/studio-rpc-client.ts';

/**
 * What a person chose of a snapshot's favorite state: its id, and the finder's record of it when it is chosen a
 * favorite, none when it is chosen no favorite.
 */
const FavoriteChoiceSchema = Schema.Struct({
  id: SnapshotIdSchema,
  snapshot: Schema.optionalKey(SnapshotSchema),
});

/**
 * When an optimistic favorite shows it was saved: the epoch, until the refetch that the run's end starts brings the
 * saved time.
 */
const UNSAVED = DateTime.makeUnsafe(0);

/**
 * Saves a snapshot a favorite when the choice carries its record, and removes the favorite otherwise. Runs of one
 * snapshot queue in the order they were issued, so the last choice is the one saved; the favorite shows at once, and a
 * run that ends refetches the favorites, which settle on what the Worker saved. It reports nothing: a save that failed
 * shows the saved state again.
 */
export class SetSnapshotFavorite extends Command.Service<SetSnapshotFavorite>()('@studio/site/features/snapshots/client/snapshot-choice-commands/SetSnapshotFavorite', {
  args: FavoriteChoiceSchema,
  group: ['id'],
  invalidates: () => {
    return [SNAPSHOT_FAVORITES_TAG];
  },
  mode: 'queue',
  optimistic: ({ id, snapshot }) => {
    return [
      ListSnapshotFavorites.patch({}, ({ favorites }) => {
        const others = Array.filter(favorites, (favorite) => {
          return favorite.snapshot.id !== id;
        });

        return {
          favorites: Option.match(Option.fromUndefinedOr(snapshot), {
            onNone: () => {
              return others;
            },
            onSome: (record) => {
              return [
                {
                  licenceCheckedAt: UNSAVED,
                  notes: '',
                  savedAt: UNSAVED,
                  snapshot: record,
                },
                ...others,
              ];
            },
          }),
        };
      }),
    ];
  },
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ id, snapshot }) => {
        return Option.match(Option.fromUndefinedOr(snapshot), {
          onNone: () => {
            return studioRpcClient.UnfavoriteSnapshot({
              id,
            });
          },
          onSome: (record) => {
            return studioRpcClient.FavoriteSnapshot({
              snapshot: record,
            });
          },
        }).pipe(Effect.ignore);
      };
    }),
  );
}

/**
 * What a person chose of a snapshot's rejection: its id, and whether it is rejected.
 */
const RejectionChoiceSchema = Schema.Struct({
  id: SnapshotIdSchema,
  isRejected: Schema.Boolean,
});

/**
 * Rejects a snapshot or takes its rejection back. Runs of one snapshot queue in the order they were issued; the
 * gallery leaves the snapshot out, or shows it again, at once. It reports nothing: a save that failed shows the saved
 * state again.
 */
export class SetSnapshotRejection extends Command.Service<SetSnapshotRejection>()('@studio/site/features/snapshots/client/snapshot-choice-commands/SetSnapshotRejection', {
  args: RejectionChoiceSchema,
  group: ['id'],
  invalidates: () => {
    return [SNAPSHOT_REJECTIONS_TAG];
  },
  mode: 'queue',
  optimistic: ({ id, isRejected }) => {
    return [
      ListSnapshotRejections.patch({}, ({ ids }) => {
        const others = Array.filter(ids, (rejected) => {
          return rejected !== id;
        });

        if (!isRejected) {
          return {
            ids: others,
          };
        }

        return {
          ids: [id, ...others],
        };
      }),
    ];
  },
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return ({ id, isRejected }) => {
        const request = {
          id,
        };

        if (isRejected) {
          return studioRpcClient.RejectSnapshot(request).pipe(Effect.ignore);
        }

        return studioRpcClient.UndoSnapshotRejection(request).pipe(Effect.ignore);
      };
    }),
  );
}

/**
 * Saves the filters as the person's search defaults. They show at once, and a run that ends refetches them. It reports
 * nothing: a save that failed shows the saved defaults again.
 */
export class SaveSnapshotDefaults extends Command.Service<SaveSnapshotDefaults>()('@studio/site/features/snapshots/client/snapshot-choice-commands/SaveSnapshotDefaults', {
  args: SnapshotPreferencesSchema,
  invalidates: () => {
    return [SNAPSHOT_PREFERENCES_TAG];
  },
  mode: 'queue',
  optimistic: (preferences) => {
    return [
      ReadSnapshotPreferences.patch({}, () => {
        return preferences;
      }),
    ];
  },
}) {
  /**
   * The command answered by the Studio RPC client.
   */
  static readonly layer = this.toLayer(
    StudioRpcClient.useSync((studioRpcClient) => {
      return (preferences) => {
        return studioRpcClient.SaveSnapshotPreferences(preferences).pipe(Effect.ignore);
      };
    }),
  );
}
