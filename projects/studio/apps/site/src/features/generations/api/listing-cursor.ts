import { Function, Option, Result, Schema } from 'effect';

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
 * Which way a listing continues from its position: towards newer entries, left out for the default, towards older ones.
 */
export const ListingDirectionSchema = Schema.Literal('newer');

/**
 * Where a listing page starts: next to a position, towards older entries after it or, with a direction, towards newer
 * entries before it.
 */
export const ListingFromSchema = Schema.Struct({
  ...ListingPositionSchema.fields,
  direction: Schema.optionalKey(ListingDirectionSchema),
});

/**
 * Where a listing page starts, as {@link ListingFromSchema} decodes it.
 */
type ListingFrom = typeof ListingFromSchema.Type;

/**
 * The start a listing cursor carries: the position the page continues from and the way it goes, as base64url JSON
 * text, so clients pass it back without reading it.
 */
const CursorPositionSchema = Schema.toType(ListingCursorSchema).pipe(Schema.decodeTo(Schema.StringFromBase64Url.pipe(Schema.decodeTo(Schema.fromJsonString(ListingFromSchema)))));

/**
 * Decodes a listing cursor into its position.
 */
const decodeCursor = Schema.decodeResult(CursorPositionSchema);

/**
 * Encodes a start as the cursor of the page that continues from it.
 */
export const listingCursor = Schema.encodeEffect(CursorPositionSchema);

/**
 * Parses a listing cursor into the start it continues from; an absent cursor starts the listing, and a cursor
 * Studio did not issue fails validation.
 */
export const requireListingPosition = (cursor: ListingCursor | undefined): Result.Result<Option.Option<ListingFrom>, ValidationError> => {
  return Option.match(Option.fromUndefinedOr(cursor), {
    onNone: Function.constant(Result.succeedNone),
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
