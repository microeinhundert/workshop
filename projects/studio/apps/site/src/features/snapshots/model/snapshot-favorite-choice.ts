import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, Option } from 'effect';

import type { SnapshotFavorite, SnapshotFavoriteChoice } from '#src/features/snapshots/model/snapshot-choices.ts';
import { favoriteOf } from '#src/features/snapshots/model/snapshot-visible.ts';

/**
 * What the people around a favorite control know: the favorites saved so far, and the snapshots the page shows.
 */
export interface FavoriteChoiceContext {
  readonly favorites: readonly SnapshotFavorite[];
  readonly snapshots: readonly Snapshot[];
}

/**
 * What a press of the favorite control of the snapshot under an id chooses: no favorite while it is one, else a
 * favorite with the finder's record of it. None for a snapshot the page does not show, which nothing could save.
 */
export const toggledFavorite = (id: SnapshotId, { favorites, snapshots }: FavoriteChoiceContext): Option.Option<SnapshotFavoriteChoice> => {
  if (Option.isSome(favoriteOf(favorites, id))) {
    return Option.some({
      id,
    });
  }

  return Option.map(
    Array.findFirst(snapshots, (snapshot) => {
      return snapshot.id === id;
    }),
    (snapshot) => {
      return {
        id,
        snapshot,
      };
    },
  );
};
