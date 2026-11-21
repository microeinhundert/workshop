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
