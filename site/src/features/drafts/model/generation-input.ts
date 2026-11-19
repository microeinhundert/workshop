import { Schema } from 'effect';

import { ChoicesSchema } from '@/features/drafts/model/composition-choices';
import { OutfitSchema } from '@/features/drafts/model/composition-outfits';
import { LayoutRowSchema } from '@/features/drafts/model/layout-rows';
import { OptionalReferenceSchema } from '@/features/drafts/model/reference-images';
import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { GenerationRefWire } from '@/shared/model/identity';
import { ImageReferenceSchema } from '@/shared/model/images';

/**
 * Reference to the generation a composition was derived from, in the wire form of its generation reference.
 */
export const ParentSchema = Schema.toEncoded(GenerationRefWire);

/**
 * Reference to the generation a composition was derived from.
 */
export type ParentRef = typeof ParentSchema.Type;

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it.
 */
export const GenerationInputSchema = Schema.Struct({
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.NullOr(ParentSchema),
  person: ImageReferenceSchema,
  prompt: Schema.String,
  references: Schema.Array(OptionalReferenceSchema),
  resolution: ResolutionSchema,
  scene: ImageReferenceSchema,
});

/**
 * The complete composition a generation was submitted with, kept so follow-up drafts can branch from it.
 */
export type GenerationInput = typeof GenerationInputSchema.Type;
