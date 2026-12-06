import { Schema, Struct } from 'effect';

import { StageOptionSchema } from '#src/features/drafts/model/stage-option.ts';

/**
 * The two ways a user delegates creative decisions.
 */
const GenerationModeSchema = Schema.Literals(['surprise_me', 'walk_through']);

/**
 * A confirmed generation mode, saved with the composition and its generation snapshots.
 */
export const GenerationModeAnswerSchema = StageOptionSchema.mapFields(
  Struct.assign({
    id: GenerationModeSchema,
  }),
);

/**
 * The fixed choices shown after both required images.
 */
export const GENERATION_MODE_OPTIONS = [
  GenerationModeAnswerSchema.make({
    details: 'I choose the creative answers for you from your photos and preferences, then generate one image.',
    id: 'surprise_me',
    label: 'Surprise me',
  }),
  GenerationModeAnswerSchema.make({
    details: 'Choose the creative details step by step, then generate one image.',
    id: 'walk_through',
    label: 'Walk through',
  }),
];
