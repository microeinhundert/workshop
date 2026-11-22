import { Array, Option, Result, Schema, String } from 'effect';

import { presentText } from '#src/shared/lib/present-text.ts';
import { requireGenerationRef } from '#src/shared/model/identifiers.ts';
import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Separates the draft id from the request id in a listing cursor; identifiers never contain it.
 */
const SEPARATOR = '/';

/**
 * Where a listing continues: after the record with these keys, or from the start when both are empty.
 */
export const ListingPositionSchema = Schema.Struct({
  draftId: Schema.String,
  requestId: Schema.String,
});

/**
 * Where a listing continues, as {@link ListingPositionSchema} decodes it.
 */
export type ListingPosition = typeof ListingPositionSchema.Type;

/**
 * The position of a listing's start, before every key.
 */
const START: ListingPosition = {
  draftId: '',
  requestId: '',
};

/**
 * The cursor of the listing page that continues after a record: its draft and request ids.
 */
export const generationListingCursor = (ref: ListingPosition) => {
  return `${ref.draftId}${SEPARATOR}${ref.requestId}`;
};

/**
 * Parses a listing cursor into the position it continues after; an absent cursor starts the listing, and a cursor
 * Studio did not issue fails validation.
 */
export const requireListingPosition = (cursor: string | undefined): Result.Result<ListingPosition, ValidationError> => {
  return Option.match(presentText(cursor), {
    onNone: () => {
      return Result.succeed(START);
    },
    onSome: (text) => {
      const parts = String.split(text, SEPARATOR);

      const requestId = Option.getOrElse(Array.get(parts, 1), () => {
        return '';
      });

      return Result.mapError(
        requireGenerationRef({
          draftId: Array.headNonEmpty(parts),
          requestId,
        }),
        () => {
          return ValidationError.make({
            message: 'Invalid listing cursor',
          });
        },
      );
    },
  });
};
