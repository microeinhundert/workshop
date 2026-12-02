import { Schema } from 'effect';

/**
 * The prompt shown for a generation and where it came from.
 */
export const PromptDetailsSchema = Schema.Struct({
  source: Schema.Literals(['submitted', 'unavailable']),
  text: Schema.String,
});

/**
 * The prompt shown for a generation and where it came from.
 */
export type PromptDetails = typeof PromptDetailsSchema.Type;
