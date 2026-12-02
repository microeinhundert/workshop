import { Schema, Struct } from 'effect';

import { COMPOSITION_FIELDS } from '#src/features/drafts/model/composition-fields.ts';
import { ImageReferenceSchema } from '#src/shared/model/images.ts';

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it: the draft's
 * confirmed answers, prompt, layout, settings, parent, correction and references, with both primary images present.
 */
export const GenerationInputSchema = Schema.Struct({
  ...Struct.pick(COMPOSITION_FIELDS, ['answers', 'boxes', 'correction', 'outfits', 'parent', 'prompt', 'references', 'resolution']),
  person: ImageReferenceSchema,
  scene: ImageReferenceSchema,
});

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it.
 */
export type GenerationInput = typeof GenerationInputSchema.Type;
