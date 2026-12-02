import { Effect, Schema } from 'effect';

import { OutfitSchema } from '#src/features/drafts/model/composition-outfits.ts';
import { CorrectionSchema } from '#src/features/drafts/model/correction.ts';
import { LayoutRowSchema } from '#src/features/drafts/model/layout-rows.ts';
import { ReferenceSetSchema } from '#src/features/drafts/model/reference-images.ts';
import { ResolutionSchema } from '#src/features/drafts/model/resolution.ts';
import { StageAnswersSchema } from '#src/features/drafts/model/stage-answers.ts';
import { DraftIdSchema, GenerationRefSchema, RequestIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The fields of a draft, as stored: its attached images, its confirmed questionnaire answers, its prompt, layout and
 * settings, the generation it was
 * derived from (its reference, absent for a draft started fresh), the requested output an automatic correction draft
 * spends the verification budget of, when an individual generation claimed it, and its revision state. A generation input
 * snapshots a subset of them.
 */
export const COMPOSITION_FIELDS = {
  ...ReferenceSetSchema.fields,
  answers: StageAnswersSchema,
  boxes: Schema.Array(LayoutRowSchema),
  claimedAt: Schema.OptionFromOptionalKey(Schema.DateTimeUtcFromString).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  correction: Schema.OptionFromOptionalKey(CorrectionSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  id: DraftIdSchema,
  lastJob: Schema.optionalKey(RequestIdSchema),
  outfits: Schema.Array(OutfitSchema),
  parent: Schema.OptionFromOptionalKey(GenerationRefSchema).pipe(Schema.withConstructorDefault(Effect.succeedNone)),
  prompt: Schema.String,
  resolution: ResolutionSchema,
  revisionInstruction: Schema.optionalKey(Schema.String),
  revisionPending: Schema.Boolean,
  updated: Schema.DateTimeUtcFromString,
};
