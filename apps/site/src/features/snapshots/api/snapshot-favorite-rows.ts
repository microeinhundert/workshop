import { SnapshotSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Predicate, Schema, Struct } from 'effect';

import { type SnapshotFavorite, SnapshotNotesSchema, SnapshotRatingSchema } from '#src/features/snapshots/model/snapshot-choices.ts';

/**
 * A saved snapshot's row: the finder's record decoded from its JSON column, the check and save times, and the rating
 * and notes, whose rating is null until a person rates.
 */
export const FavoriteRowSchema = Schema.Struct({
  licenceCheckedAt: Schema.DateTimeUtcFromString,
  notes: SnapshotNotesSchema,
  rating: Schema.NullOr(SnapshotRatingSchema),
  savedAt: Schema.DateTimeUtcFromString,
  snapshot: Schema.fromJsonString(SnapshotSchema),
});

/**
 * A saved snapshot as its row reads: a rating that is none is left out.
 */
export const favoriteOf = (row: typeof FavoriteRowSchema.Type): SnapshotFavorite => {
  const favorite = Struct.omit(row, ['rating']);

  if (Predicate.isNull(row.rating)) {
    return favorite;
  }

  return {
    ...favorite,
    rating: row.rating,
  };
};
