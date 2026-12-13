import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';

/**
 * Concrete creative choices delegated for the fixture's replacement composition.
 */
export const CREATIVE_ANSWERS = {
  accessories: {
    id: 'none',
    label: 'None',
  },
  clothing: {
    id: 'reference_outfit',
    label: 'Reference outfit',
  },
  expression: {
    id: 'neutral',
    label: 'Neutral',
  },
  framing: {
    id: 'original_scene',
    label: 'Original scene',
  },
  gaze: {
    id: 'toward_camera',
    label: 'Toward camera',
  },
  hairstyle: {
    hasLongVisibleHair: false,
    id: 'reference_hair',
    label: 'Short reference hair',
  },
  operation: {
    id: 'replace',
    label: 'Replace',
  },
  pose: {
    id: 'scene_pose',
    label: 'Standing scene pose',
  },
  target: {
    id: 'foreground_person',
    label: 'Foreground person',
  },
} as const satisfies StageAnswers;

/**
 * Confirmed choices for a complete walk-through.
 */
export const WALK_THROUGH_ANSWERS = {
  ...CREATIVE_ANSWERS,
  generationMode: {
    id: 'walk_through',
    label: 'Walk through',
  },
} as const satisfies StageAnswers;
