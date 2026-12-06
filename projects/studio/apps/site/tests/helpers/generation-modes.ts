import { GenerationModeAnswerSchema } from '#src/features/drafts/model/generation-mode.ts';

/**
 * The mode that has the assistant choose the creative answers.
 */
export const SURPRISE_ME_MODE = GenerationModeAnswerSchema.make({
  details: 'I choose the creative answers for you.',
  id: 'surprise_me',
  label: 'Surprise me',
});

/**
 * The mode that walks the user through the creative questions.
 */
export const WALK_THROUGH_MODE = GenerationModeAnswerSchema.make({
  details: 'Choose the creative details step by step.',
  id: 'walk_through',
  label: 'Walk through',
});
