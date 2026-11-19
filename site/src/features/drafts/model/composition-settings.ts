import { Schema } from 'effect';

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
