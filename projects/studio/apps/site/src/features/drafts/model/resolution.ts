import { Schema } from 'effect';

/**
 * An output resolution FLUX 3.1 Image supports; `ResolutionSchema.literals` lists them all: megapixel counts, the
 * pixel areas of a 1024, 2048 or 4096 square, the four 16:9 video sizes, the first image's pixel count, or the
 * model's own choice.
 */
export const ResolutionSchema = Schema.Literals(['1MP', '2MP', '4MP', '8MP', '12MP', '16MP', '1k', '2k', '4k', 'hd', 'fhd', 'qhd', 'uhd', 'match_first_image', 'auto']);

/**
 * An output resolution the provider supports.
 */
export type Resolution = typeof ResolutionSchema.Type;

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION: Resolution = '2k';
