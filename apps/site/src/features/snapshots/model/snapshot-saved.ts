import { Array, Schema } from 'effect';

import type { SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import { snapshotSummary, SnapshotSummarySchema } from '#src/features/snapshots/model/snapshot-summary.ts';

/**
 * The most favorites a model is shown at once.
 */
export const MAX_SAVED_FAVORITES = 50;

/**
 * The snapshots a person saved as favorites, newest first, as a model reads them: at most {@link MAX_SAVED_FAVORITES}
 * summaries and how many favorites there are. The collections a person grouped snapshots into belong beside
 * `favorites`, each as summaries of its own.
 */
export const SavedFavoritesSchema = Schema.Struct({
  favoriteCount: Schema.Int,
  favorites: Schema.Array(SnapshotSummarySchema),
});

/**
 * The snapshots a person saved as favorites, as {@link SavedFavoritesSchema} decodes them.
 */
export type SavedFavorites = typeof SavedFavoritesSchema.Type;

/**
 * The favorites a model reads: the newest of them as summaries, and their count.
 */
export const savedFavorites = (favorites: readonly SnapshotFavorite[]): SavedFavorites => {
  return {
    favoriteCount: favorites.length,
    favorites: Array.map(Array.take(favorites, MAX_SAVED_FAVORITES), (favorite) => {
      return snapshotSummary(favorite.snapshot);
    }),
  };
};
