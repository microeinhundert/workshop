import { Array, DateTime, Option, Result, Schema, String } from 'effect';

import type { ListingPosition } from '#src/features/generations/api/generation-listing-cursor.ts';
import { presentText } from '#src/shared/lib/present-text.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Separates the favorite time, the draft id and the request id in a favorites cursor; none of them contains it.
 */
const SEPARATOR = '/';

/**
 * Where the favorites listing continues: after the favorite with this favorite time and these keys.
 */
export const FavoritePositionSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  favoritedAt: Schema.DateTimeUtcFromString,
});

/**
 * Where the favorites listing continues, as {@link FavoritePositionSchema} decodes it.
 */
type FavoritePosition = typeof FavoritePositionSchema.Type;

/**
 * Decodes the parts of a favorites cursor into its position.
 */
const decodePosition = Schema.decodeUnknownResult(FavoritePositionSchema);

/**
 * The cursor of the favorites page that continues after a favorite: its favorite time, draft id and request id.
 */
export const favoriteListingCursor = (position: ListingPosition & Pick<FavoritePosition, 'favoritedAt'>) => {
  return Array.join([DateTime.formatIso(position.favoritedAt), position.draftId, position.requestId], SEPARATOR);
};

/**
 * Parses a favorites cursor into the position it continues after; an absent cursor starts the listing at the newest
 * favorite, and a cursor Studio did not issue fails validation.
 */
export const requireFavoritePosition = (cursor: string | undefined): Result.Result<Option.Option<FavoritePosition>, ValidationError> => {
  return Option.match(presentText(cursor), {
    onNone: () => {
      return Result.succeed(Option.none());
    },
    onSome: (text) => {
      const [favoritedAt, draftId, requestId] = String.split(text, SEPARATOR);

      return Result.mapBoth(
        decodePosition({
          draftId,
          favoritedAt,
          requestId,
        }),
        {
          onFailure: () => {
            return ValidationError.make({
              message: 'Invalid favorites cursor',
            });
          },
          onSuccess: Option.some,
        },
      );
    },
  });
};
