import { LookupTable } from '@microeinhundert/effect-kit';

import type { StageId } from '#src/features/drafts/model/stage-catalog.ts';

/**
 * The short title each questionnaire stage is shown under, where a person reads the draft rather than a model.
 */
export const STAGE_TITLES = LookupTable.make<StageId, string>({
  accessories: 'Accessories',
  clothing: 'Clothing',
  expression: 'Expression',
  framing: 'Framing',
  gaze: 'Gaze',
  generationMode: 'Generation mode',
  groupCount: 'Number of images',
  hairDrape: 'Hair drape',
  hairstyle: 'Hairstyle',
  lighting: 'Lighting',
  operation: 'Placement mode',
  person: 'Person photo',
  placement: 'Placement',
  pose: 'Pose',
  reviewAndGenerate: 'Review and generate',
  scene: 'Scene photo',
  target: 'Target person',
});
