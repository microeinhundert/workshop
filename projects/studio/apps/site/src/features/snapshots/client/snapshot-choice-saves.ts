import type { Command } from '@effect/ui';
import { LookupTable } from '@microeinhundert/effect-kit';
import { type SnapshotId, SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, DateTime, Effect, Function, Match, Predicate, Schema, Struct, Tuple } from 'effect';

import { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { collectionPatchesOf, saveCollectionChoice, SnapshotCollectionChoiceSchema, type SnapshotCollectionClient } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import {
  SnapshotAssessmentSchema,
  type SnapshotChoiceRequestSchema,
  SnapshotFavoriteChoiceSchema,
  type SnapshotFavoriteRequestSchema,
  type SnapshotFavoriteSchema,
  SnapshotPreferencesSchema,
  type SnapshotRejectionChoiceSchema,
  type SnapshotRejectionStateSchema,
} from '#src/features/snapshots/model/snapshot-choices.ts';
import { pendingFavorite } from '#src/features/snapshots/model/snapshot-pending-favorite.ts';
import { SNAPSHOT_COLLECTIONS_TAG, SNAPSHOT_FAVORITES_TAG, SNAPSHOT_PREFERENCES_TAG, SNAPSHOT_REJECTIONS_TAG } from '#src/shared/client/rpc/query-tags.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';

/**
 * A press to reject a snapshot or to take its rejection back: the snapshot and whether it is rejected. The time of the
 * press joins it before the choice is saved (`pressedRejection`).
 */
export const RejectionPressSchema = Schema.Struct({
  id: SnapshotIdSchema,
  isRejected: Schema.Boolean,
});

/**
 * Reads the time of a press to reject a snapshot, or to take its rejection back, by the browser's clock: the press with
 * its time, which the choice to save carries. The page reads it in `ReadRejectionTime`, queued per snapshot (the root's
 * `ReadUndoTime` reads the clock itself), so its presses reach their saves in the order they were made.
 */
export const pressedRejection = (press: typeof RejectionPressSchema.Type) => {
  return Effect.map(DateTime.now, (chosenAt) => {
    return {
      ...press,
      chosenAt,
    };
  });
};

/**
 * What a person chose of the snapshots, by kind: a rating and notes (`Assessment`), the search defaults (`Defaults`), a
 * snapshot saved as a favorite or taken back (`Favorite`: its id, and the finder's record of it when it is chosen a
 * favorite), a snapshot rejected or its rejection taken back (`Rejection`), and a change of the collections
 * (`Collection`, see `SnapshotCollectionChoiceSchema`). One command per issuer carries a choice, as every save of a
 * favorite does, so the issuer that saves it names it in its messages.
 */
export const SnapshotChoiceSchema = Schema.TaggedUnion({
  Assessment: SnapshotAssessmentSchema.fields,
  Collection: {
    change: SnapshotCollectionChoiceSchema,
  },
  Defaults: SnapshotPreferencesSchema.fields,
  Favorite: SnapshotFavoriteChoiceSchema.fields,
  Rejection: {
    ...RejectionPressSchema.fields,
    chosenAt: Schema.DateTimeUtcFromString,
  },
});

/**
 * What a person chose, as {@link SnapshotChoiceSchema} decodes it.
 */
export type SnapshotChoice = typeof SnapshotChoiceSchema.Type;

/**
 * What the saves ask of the Studio RPC client: its calls on the choices, each answering as the Worker does or ending
 * with a failure. The client satisfies it, and a test answers it with a fake that fails.
 */
export interface SnapshotChoiceClient extends SnapshotCollectionClient {
  readonly AssessSnapshot: (assessment: typeof SnapshotAssessmentSchema.Type) => Effect.Effect<typeof SnapshotFavoriteSchema.Type, CallFailure>;
  readonly FavoriteSnapshot: (request: typeof SnapshotFavoriteRequestSchema.Type) => Effect.Effect<typeof SnapshotChoiceRequestSchema.Type, CallFailure>;
  readonly SaveSnapshotPreferences: (preferences: typeof SnapshotPreferencesSchema.Type) => Effect.Effect<typeof SnapshotPreferencesSchema.Type, CallFailure>;
  readonly SetSnapshotRejection: (choice: typeof SnapshotRejectionChoiceSchema.Type) => Effect.Effect<typeof SnapshotRejectionStateSchema.Type, CallFailure>;
  readonly UnfavoriteSnapshot: (request: typeof SnapshotChoiceRequestSchema.Type) => Effect.Effect<typeof SnapshotChoiceRequestSchema.Type, CallFailure>;
}

/**
 * How the saves of one kind of choice run: queued, in the order one issuer issued them.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options of the command that reads the time of a press to reject a snapshot: the press as the args, its runs
 * queued per snapshot.
 */
export const REJECTION_TIME_READ = {
  args: RejectionPressSchema.fields,
  group: Tuple.make('id'),
  mode: QUEUE,
};

/**
 * The query tags a choice refreshes once its run ends: the favorites for a favorite and a rating, the rejections for a
 * rejection and the saved defaults for the defaults.
 */
const INVALIDATED_BY = LookupTable.make<SnapshotChoice['_tag'], readonly (typeof SNAPSHOT_FAVORITES_TAG)[]>({
  Assessment: [SNAPSHOT_FAVORITES_TAG],
  Collection: [SNAPSHOT_COLLECTIONS_TAG],
  Defaults: [SNAPSHOT_PREFERENCES_TAG],
  Favorite: [SNAPSHOT_FAVORITES_TAG],
  Rejection: [SNAPSHOT_REJECTIONS_TAG],
});

/**
 * The favorites with a snapshot first, as its pending favorite, and without any earlier favorite of it.
 */
const withFavorite = (snapshot: Snapshot) => {
  return ListSnapshotFavorites.patch({}, ({ favorites }) => {
    return {
      favorites: [
        pendingFavorite(snapshot),
        ...Array.filter(favorites, (favorite) => {
          return favorite.snapshot.id !== snapshot.id;
        }),
      ],
    };
  });
};

/**
 * The favorites without the snapshot of an id.
 */
const withoutFavorite = (id: SnapshotId) => {
  return ListSnapshotFavorites.patch({}, ({ favorites }) => {
    return {
      favorites: Array.filter(favorites, (favorite) => {
        return favorite.snapshot.id !== id;
      }),
    };
  });
};

/**
 * The rejections with the snapshot of an id first while it is rejected, and without it otherwise.
 */
const withRejection = (id: SnapshotId, isRejected: boolean) => {
  return ListSnapshotRejections.patch({}, ({ ids }) => {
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
  });
};

/**
 * What a choice shows from the moment its run is issued: a new favorite joins the favorites first, with the epoch for
 * the times the Worker sets, a removed favorite leaves them, a rejection joins the rejections or leaves them, and the
 * saved defaults show at once. A rating shows once the refetch the run's end starts brings what the Worker saved, as
 * every choice does, and the refetch replaces a pending favorite.
 */
const patchesOf = Match.type<SnapshotChoice>().pipe(
  Match.tag('Assessment', Function.constant([])),
  Match.tag('Collection', ({ change }) => {
    return collectionPatchesOf(change);
  }),
  Match.tag('Defaults', (defaults) => {
    return [ReadSnapshotPreferences.patch({}, Function.constant(Struct.omit(defaults, ['_tag'])))];
  }),
  Match.tag('Favorite', ({ id, snapshot }) => {
    if (Predicate.isNotUndefined(snapshot)) {
      return [withFavorite(snapshot)];
    }

    return [withoutFavorite(id)];
  }),
  Match.tag('Rejection', ({ id, isRejected }) => {
    return [withRejection(id, isRejected)];
  }),
  Match.exhaustive,
);

/**
 * The args of a save of a choice: the choice.
 */
interface ChoiceArgs {
  readonly choice: SnapshotChoice;
}

/**
 * The options every save of a choice is declared with: the choice as the args, the runs of one issuer queued, the
 * refresh of the queries the choice shows once a run ends, and what it shows from the moment the run is issued. Each
 * issuer declares its own `Command.Service` from them, answering with its own messages. The page rejects and the root
 * takes a rejection back, two instances whose queues do not order their runs, so a rejection carries the time of its
 * press by the browser's clock (`pressedRejection`) and the Worker keeps the later press, whatever order the saves
 * reach it in.
 */
export const CHOICE_SAVE = {
  args: {
    choice: SnapshotChoiceSchema,
  },
  invalidates: ({ choice }: ChoiceArgs) => {
    return INVALIDATED_BY.get(choice._tag);
  },
  mode: QUEUE,
  optimistic: ({ choice }: ChoiceArgs) => {
    return patchesOf(choice);
  },
};

/**
 * Saves a rejection through the Studio RPC client, with the time of its press.
 */
const saveRejection = (client: Pick<SnapshotChoiceClient, 'SetSnapshotRejection'>, rejection: typeof SnapshotRejectionChoiceSchema.Type) => {
  return client.SetSnapshotRejection(rejection);
};

/**
 * Saves a favorite choice through the Studio RPC client: saves the snapshot as a favorite when the choice carries its
 * record and removes the favorite otherwise.
 */
const saveFavorite = (client: Pick<SnapshotChoiceClient, 'FavoriteSnapshot' | 'UnfavoriteSnapshot'>, { id, snapshot }: typeof SnapshotFavoriteChoiceSchema.Type) => {
  if (Predicate.isNotUndefined(snapshot)) {
    return client.FavoriteSnapshot({
      snapshot,
    });
  }

  return client.UnfavoriteSnapshot({
    id,
  });
};

/**
 * Saves a choice through the Studio RPC client, answering the call of its kind.
 */
export const saveChoice = (client: SnapshotChoiceClient, choice: SnapshotChoice) => {
  return Match.value(choice).pipe(
    Match.tag('Assessment', (assessment) => {
      return client.AssessSnapshot(Struct.omit(assessment, ['_tag']));
    }),
    Match.tag('Collection', ({ change }) => {
      return saveCollectionChoice(client, change);
    }),
    Match.tag('Defaults', (defaults) => {
      return client.SaveSnapshotPreferences(Struct.omit(defaults, ['_tag']));
    }),
    Match.tag('Favorite', (favorite) => {
      return saveFavorite(client, favorite);
    }),
    Match.tag('Rejection', (rejection) => {
      return saveRejection(client, Struct.omit(rejection, ['_tag']));
    }),
    Match.exhaustive,
  );
};
