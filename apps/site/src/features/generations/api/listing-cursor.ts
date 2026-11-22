import { Option, Result, Schema } from 'effect';

import { GenerationRefSchema } from '#src/shared/model/identifiers.ts';
import { type ListingCursor, ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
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
 * The position a listing cursor carries: the position the next page continues after, as base64url JSON text, so
 * clients pass it back without reading it.
 */
const CursorPositionSchema = Schema.toType(ListingCursorSchema).pipe(Schema.decodeTo(Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(ListingPositionSchema)))));

/**
 * Decodes a listing cursor into its position.
 */
const decodeCursor = Schema.decodeResult(CursorPositionSchema);

/**
 * Encodes a position as the cursor of the page that continues after it.
 */
export const listingCursor = Schema.encodeEffect(CursorPositionSchema);

/**
 * Parses a listing cursor into the position it continues after; an absent cursor starts the listing, and a cursor
 * Studio did not issue fails validation.
 */
export const requireListingPosition = (cursor: ListingCursor | undefined): Result.Result<Option.Option<ListingPosition>, ValidationError> => {
  return Option.match(Option.fromUndefinedOr(cursor), {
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
