import { Effect, Schema } from 'effect';

import { ChoicesSchema } from '@/features/drafts/model/composition-choices';
import { OutfitSchema } from '@/features/drafts/model/composition-outfits';
import { LayoutRowSchema } from '@/features/drafts/model/layout-rows';
import { ReferenceSetSchema } from '@/features/drafts/model/reference-images';
import { ResolutionSchema } from '@/features/drafts/model/resolution';
import { GenerationRefSchema, IdentifierSchema } from '@/shared/model/identity';

/**
 * The fields of a draft, as stored: its attached images, its prompt, layout and settings, the generation it was
 * derived from (its reference, with the ids under their wire names, absent for a draft started fresh) and its
 * revision state. A generation input snapshots a subset of them.
 */
export const COMPOSITION_FIELDS = {
  ...ReferenceSetSchema.fields,
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  id: IdentifierSchema,
  last_job: Schema.optionalKey(Schema.String),
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.OptionFromOptionalKey(GenerationRefSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  prompt: Schema.String,
  resolution: ResolutionSchema,
  revision_instruction: Schema.optionalKey(Schema.String),
  revision_pending: Schema.Boolean,
  updated: Schema.DateTimeUtcFromString,
};
