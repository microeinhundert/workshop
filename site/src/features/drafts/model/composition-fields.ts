import { Schema } from 'effect';

import { ChoicesSchema } from '@/features/drafts/model/composition-choices';
import { OutfitSchema } from '@/features/drafts/model/composition-outfits';
import { LayoutRowSchema } from '@/features/drafts/model/layout-rows';
import { ReferenceSetSchema } from '@/features/drafts/model/reference-images';
import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { GenerationRefWire, IdentifierSchema } from '@/shared/model/identity';

/**
 * Reference to the generation a composition was derived from, in the wire form of its generation reference.
 */
export const ParentSchema = Schema.toEncoded(GenerationRefWire);

/**
 * Reference to the generation a composition was derived from.
 */
export type ParentRef = typeof ParentSchema.Type;

/**
 * The fields of a draft, as stored: its attached images, its prompt, layout and settings, where it was derived from
 * and its revision state. A generation input snapshots a subset of them.
 */
export const COMPOSITION_FIELDS = {
  ...ReferenceSetSchema.fields,
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  id: IdentifierSchema,
  lastJob: Schema.optional(Schema.String),
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.NullOr(ParentSchema),
  prompt: Schema.String,
  resolution: ResolutionSchema,
  revision_instruction: Schema.optional(Schema.String),
  revision_pending: Schema.Boolean,
  updated: Schema.DateTimeUtcFromString,
};
