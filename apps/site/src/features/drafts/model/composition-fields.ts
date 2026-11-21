import { GenerationRefSchema, IdentifierSchema } from '@studio/shared/model/identifiers.ts';
import { Effect, Schema } from 'effect';

import { ChoicesSchema } from '#src/features/drafts/model/composition-choices.ts';
import { OutfitSchema } from '#src/features/drafts/model/composition-outfits.ts';
import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';
import { ReferenceSetSchema } from '#src/features/drafts/model/reference-images.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';

/**
 * The fields of a draft, as stored: its attached images, its prompt, layout and settings, the generation it was
 * derived from (its reference, absent for a draft started fresh) and its revision state. A generation input
 * snapshots a subset of them.
 */
export const COMPOSITION_FIELDS = {
  ...ReferenceSetSchema.fields,
  boxes: Schema.Array(LayoutRowSchema),
  choices: ChoicesSchema,
  id: IdentifierSchema,
  lastJob: Schema.optionalKey(Schema.String),
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.OptionFromOptionalKey(GenerationRefSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  prompt: Schema.String,
  resolution: ResolutionSchema,
  revisionInstruction: Schema.optionalKey(Schema.String),
  revisionPending: Schema.Boolean,
  updated: Schema.DateTimeUtcFromString,
};
