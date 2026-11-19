import { Array, Result, Schema, String } from 'effect';

import { ValidationError } from '@/shared/model/domain-errors';

/**
 * Largest serialized size of the styling choices object.
 */
const MAX_CHOICES_LENGTH = 10_000;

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
 * Output resolutions the provider supports.
 */
export const RESOLUTIONS = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'] as const;

/**
 * An output resolution the provider supports.
 */
export const ResolutionSchema = Schema.Literals(RESOLUTIONS);

/**
 * An output resolution the provider supports.
 */
export type Resolution = typeof ResolutionSchema.Type;

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION: Resolution = '2k';

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export const ChoicesSchema = Schema.JsonObject;

/**
 * Free-form choices a user made while composing, keyed by option name.
 */
export type Choices = typeof ChoicesSchema.Type;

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
 * Serializes styling choices to JSON text, failing when they cannot be represented as JSON.
 */
const encodeChoices = Schema.encodeResult(Schema.fromJsonString(Schema.Unknown));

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
 * Validates that styling choices serialize to JSON within the size limit.
 */
export const requireChoices = (choices: Choices) => {
  return Result.gen(function* () {
    const serialized = yield* Result.mapError(encodeChoices(choices), () => {
      return ValidationError.make({ message: 'Invalid choices' });
    });

    if (String.length(serialized) > MAX_CHOICES_LENGTH) {
      return yield* Result.fail(ValidationError.make({ message: 'Choices too long' }));
    }

    return choices;
  });
};

/**
 * Validates that outfits are a list within the outfit limit and returns them with their text clipped to the
 * storage limits.
 */
export const requireOutfits = (outfits: readonly Outfit[]): Result.Result<readonly Outfit[], ValidationError> => {
  if (Array.length(outfits) > MAX_OUTFITS) {
    return Result.fail(ValidationError.make({ message: 'Invalid outfits' }));
  }

  return Result.succeed(Array.map(outfits, clipOutfit));
};
