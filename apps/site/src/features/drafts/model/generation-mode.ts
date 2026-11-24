import { Schema, Struct } from 'effect';

import { StageOptionSchema } from '#src/features/drafts/model/stage-option.ts';

/**
 * The three ways a user delegates creative decisions and paid visual corrections.
 */
export const GenerationModeSchema = Schema.Literals(['surprise_me', 'walk_through', 'walk_through_and_verify']);

/**
 * A confirmed generation mode, saved with the composition and its generation snapshots.
 */
export const GenerationModeAnswerSchema = StageOptionSchema.mapFields(
  Struct.assign({
    id: GenerationModeSchema,
  }),
);

/**
 * Additional paid attempts authorized by selecting the verification mode, shared across the requested composition.
 */
export const MAX_VERIFICATION_RETRIES = 5;

/**
 * The fixed choices shown after both required images, with the paid retry limit visible before selection.
 */
export const GENERATION_MODE_OPTIONS = [
  GenerationModeAnswerSchema.make({
    details: 'I choose the creative answers for you from your photos and preferences, then generate one image. No automatic paid retries.',
    id: 'surprise_me',
    label: 'Surprise me',
  }),
  GenerationModeAnswerSchema.make({
    details: 'Choose the creative details step by step, then generate one image. No automatic paid retries.',
    id: 'walk_through',
    label: 'Walk through',
  }),
  GenerationModeAnswerSchema.make({
    details: `Choose the creative details step by step. I inspect the result and automatically correct it until it looks good and fits the prompt, with up to ${MAX_VERIFICATION_RETRIES} additional paid attempts. Each attempt can incur a BFL charge.`,
    id: 'walk_through_and_verify',
    label: 'Walk through and verify',
  }),
];
