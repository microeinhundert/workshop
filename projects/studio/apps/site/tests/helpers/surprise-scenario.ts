import { Array, Effect } from 'effect';

import { GENERATION_MODE_OPTIONS } from '#src/features/drafts/model/generation-mode.ts';
import type { StageAnswers } from '#src/features/drafts/model/stage-answers.ts';
import { REPLACEMENT_ROW } from '#tests/helpers/draft-inputs.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Concrete creative choices delegated for the fixture's replacement composition.
 */
const DELEGATED_ANSWERS: StageAnswers = {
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
};

/**
 * A complete caption for that single resolved plan.
 */
export const SURPRISE_CAPTION =
  'Replace the foreground person in <ref_image_0> with the person from <ref_image_1>, standing naturally in the original scene pose, wearing their reference outfit and short reference hairstyle, with no accessories, a neutral expression and gaze toward the camera. Preserve the original framing, background and scene lighting.';

/**
 * Saves the selected mode, delegated answers and complete plan atomically, without submitting a generation.
 */
export const preparedSurprise = Effect.gen(function* () {
  const fixture = yield* studio();
  yield* fixture.connect;
  const draft = yield* fixture.draftWithImages;

  const mode = yield* Effect.fromOption(
    Array.findFirst(GENERATION_MODE_OPTIONS, (option) => {
      return option.id === 'surprise_me';
    }),
  );

  const saved = yield* fixture.tool('compose_update', {
    answers: {
      ...DELEGATED_ANSWERS,
      generationMode: mode,
    },
    boxes: [REPLACEMENT_ROW],
    draftId: draft.id,
    prompt: SURPRISE_CAPTION,
    resolution: '2k',
  });

  return {
    fixture,
    ref: {
      draftId: draft.id,
      requestId: 'surprise-request',
    },
    saved,
  };
});
