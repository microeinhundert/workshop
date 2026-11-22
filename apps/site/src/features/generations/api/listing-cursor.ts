import { Option, Result, Schema } from 'effect';

import { presentText } from '#src/shared/lib/present-text.ts';
import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Where a listing continues: after the record with this ordering time (its creation, or its favorite time in the
 * favorites listing) and these keys.
 */
export const ListingPositionSchema = Schema.Struct({
  ...GenerationRefSchema.fields,
  time: Schema.DateTimeUtcFromString,
});

/**
 * Where a listing continues, as {@link ListingPositionSchema} decodes it.
 */
export type ListingPosition = typeof ListingPositionSchema.Type;

/**
 * A listing cursor: the position the next page continues after, as base64url JSON text, so clients pass it back
 * without reading it.
 */
const ListingCursorSchema = Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(ListingPositionSchema)));

/**
 * Decodes a listing cursor into its position.
 */
const decodeCursor = Schema.decodeResult(ListingCursorSchema);

/**
 * Encodes a position as the cursor of the page that continues after it.
 */
export const listingCursor = Schema.encodeEffect(ListingCursorSchema);

/**
 * Parses a listing cursor into the position it continues after; an absent cursor starts the listing, and a cursor
 * Studio did not issue fails validation.
 */
export const requireListingPosition = (cursor: string | undefined): Result.Result<Option.Option<ListingPosition>, ValidationError> => {
  return Option.match(presentText(cursor), {
    onNone: () => {
      return Result.succeedNone;
    },
    onSome: (text) => {
      return Result.mapBoth(decodeCursor(text), {
        onFailure: () => {
          return ValidationError.make({
            message: 'Invalid listing cursor',
          });
        },
        onSuccess: Option.some,
      });
    },
  });
};
