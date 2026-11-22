import { Schema } from 'effect';

/**
 * An output resolution the provider supports; `ResolutionSchema.literals` lists them all.
 */
export const ResolutionSchema = Schema.Literals(['768sq', '1k', '1.5k', '2k', '4k', 'match_input']);

/**
 * An output resolution the provider supports.
 */
export type Resolution = typeof ResolutionSchema.Type;

/**
 * Output resolution used when a draft does not choose one.
 */
export const DEFAULT_RESOLUTION: Resolution = '2k';
