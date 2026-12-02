import { Array, Result, Schema, String } from 'effect';

import { ValidationError } from '#src/shared/model/studio-failures.ts';

/**
 * Most outfits a draft may describe.
 */
const MAX_OUTFITS = 6;

/**
 * Outfit titles are clipped to this length instead of being rejected.
 */
const MAX_OUTFIT_TITLE_LENGTH = 100;

/**
 * Outfit descriptions are clipped to this length instead of being rejected.
 */
const MAX_OUTFIT_DESCRIPTION_LENGTH = 1000;

/**
 * One outfit option, with its title and description.
 */
export const OutfitSchema = Schema.Struct({
  description: Schema.String,
  title: Schema.String,
});

/**
 * One outfit option, with its title and description.
 */
export type Outfit = typeof OutfitSchema.Type;

/**
 * Clips an outfit's title and description to their storage limits.
 */
const clipOutfit = (outfit: Outfit): Outfit => {
  return {
    description: String.takeLeft(outfit.description, MAX_OUTFIT_DESCRIPTION_LENGTH),
    title: String.takeLeft(outfit.title, MAX_OUTFIT_TITLE_LENGTH),
  };
};

/**
 * Validates that outfits are a list within the outfit limit and returns them with their text clipped to the
 * storage limits.
 */
export const requireOutfits = (outfits: readonly Outfit[]): Result.Result<readonly Outfit[], ValidationError> => {
  if (Array.length(outfits) > MAX_OUTFITS) {
    return Result.fail(
      ValidationError.make({
        message: 'Invalid outfits',
      }),
    );
  }

  return Result.succeed(Array.map(outfits, clipOutfit));
};
